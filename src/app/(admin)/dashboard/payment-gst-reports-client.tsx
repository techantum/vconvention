"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { dashboardDateKey } from "@/lib/dashboard/dashboard-metrics";
import type { ReportsSnapshot } from "@/server/services/reports-service";
import { InvoiceFolioButton, type InvoiceFolioData } from "./invoice-folio-button";
import {
  DateRangeInputs,
  REPORT_INR,
  REPORT_NUMBER,
  REPORT_SELECT_CLASS,
  ReportHeader,
  ReportPermissionDenied,
  ReportTableCard,
  diffDaysInclusive,
  downloadReportCsv,
  resolveReportDateRange,
  shiftDateKey,
  type ReportPeriod,
} from "./report-ui";

type PaymentModeBucket = "upi" | "card" | "cash" | "ota";

const MODE_LABELS: Record<PaymentModeBucket, string> = {
  upi: "UPI / Gateway",
  card: "EDC Card Terminals",
  cash: "Cash Counter",
  ota: "OTA Virtual Card / Payout",
};

function classifyPaymentMode(method: string, flow?: string): PaymentModeBucket {
  const m = method.toLowerCase();
  if (flow?.toLowerCase() === "ota" || m.includes("ota")) return "ota";
  if (m.includes("upi")) return "upi";
  if (m.includes("cash")) return "cash";
  return "card";
}

function normalizeStatusKey(status: string): string {
  const s = status.toLowerCase();
  if (
    s === "succeeded" ||
    s === "captured" ||
    s === "settled" ||
    s === "partial" ||
    s === "partially_refunded"
  ) {
    return "captured";
  }
  if (s === "refunded") return "refunded";
  if (s === "failed" || s === "cancelled") return "failed";
  return "pending";
}

function formatInrDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

export function PaymentGstReportsClient({
  kind,
  snapshot,
}: {
  kind: "payment" | "gst";
  snapshot: ReportsSnapshot;
}) {
  const today = useMemo(() => dashboardDateKey(new Date()), []);
  const [period, setPeriod] = useState<ReportPeriod>(kind === "gst" ? "month" : "30d");
  const [customStart, setCustomStart] = useState<string>(() => shiftDateKey(today, -29));
  const [customEnd, setCustomEnd] = useState<string>(today);
  const [hotelId, setHotelId] = useState<string>(
    () => pickDefaultVConventionHotelId(snapshot.hotels) || "all",
  );

  // Payment filters
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // GST filters
  const [slabFilter, setSlabFilter] = useState<string>("all");
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState<string>("all");

  const [showDetails, setShowDetails] = useState<boolean>(false);

  const dateRange = useMemo(
    () => resolveReportDateRange(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  const propertyLabel = useMemo(() => {
    if (hotelId === "all") {
      return snapshot.hotels.length === 1 ? snapshot.hotels[0].name : "All Hotels";
    }
    return snapshot.hotels.find((h) => h.id === hotelId)?.name ?? "Selected Hotel";
  }, [hotelId, snapshot.hotels]);

  // Payment Reports Data
  const paymentData = useMemo(() => {
    const filtered = snapshot.payments.filter((p) => {
      if (hotelId !== "all" && p.hotelId !== hotelId) return false;
      const created = dashboardDateKey(p.createdAt);
      if (created < dateRange.startDate || created > dateRange.endDate) return false;
      const bucket = classifyPaymentMode(p.method, p.flow);
      if (modeFilter !== "all" && bucket !== modeFilter) return false;
      const normStatus = normalizeStatusKey(p.status);
      if (statusFilter !== "all" && normStatus !== statusFilter) return false;
      return true;
    });

    const buckets: PaymentModeBucket[] = ["upi", "card", "cash", "ota"];
    const stats = new Map<PaymentModeBucket, { txCount: number; gross: number; refunds: number }>();
    for (const b of buckets) {
      if (modeFilter === "all" || modeFilter === b) {
        stats.set(b, { txCount: 0, gross: 0, refunds: 0 });
      }
    }

    for (const tx of filtered) {
      const b = classifyPaymentMode(tx.method, tx.flow);
      const cur = stats.get(b) ?? { txCount: 0, gross: 0, refunds: 0 };
      cur.txCount += 1;
      const normStatus = normalizeStatusKey(tx.status);
      if (normStatus === "captured" || normStatus === "refunded") {
        cur.gross += tx.amount;
      }
      cur.refunds += tx.refundedAmount;
      if (normStatus === "refunded" && tx.refundedAmount === 0) {
        cur.refunds += tx.amount;
      }
      stats.set(b, cur);
    }

    const rows = Array.from(stats.entries()).map(([bucket, s]) => [
      MODE_LABELS[bucket],
      REPORT_NUMBER.format(s.txCount),
      REPORT_INR.format(s.gross),
      REPORT_INR.format(s.refunds),
      REPORT_INR.format(Math.max(0, s.gross - s.refunds)),
    ]);

    return { filtered, rows };
  }, [snapshot.payments, hotelId, dateRange, modeFilter, statusFilter]);

  // GST Reports Data (uses real persisted invoices first, plus un-invoiced bookings with their stored GST)
  const gstData = useMemo(() => {
    const defaultSac = snapshot.gstSettings.accommodationHsnCode || "996311";
    const slabBuckets = new Map<
      string,
      { label: string; rate: number; taxable: number; cgst: number; sgst: number; totalTax: number }
    >();
    const invoices: InvoiceFolioData[] = [];

    function slabMeta(rate: number, sacCode: string): { key: string; label: string } {
      const rounded = Math.round(rate * 100) / 100;
      if (rounded <= 0) {
        return { key: "0", label: `0% Non-GST / Exempt • ${sacCode}` };
      }
      return { key: String(rounded), label: `${rounded}% GST Slab • ${sacCode}` };
    }

    function addToSlab(
      rate: number,
      sacCode: string,
      taxable: number,
      cgst: number,
      sgst: number,
      totalTax: number,
    ) {
      const { key, label } = slabMeta(rate, sacCode);
      const cur = slabBuckets.get(key) ?? {
        label,
        rate,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        totalTax: 0,
      };
      cur.taxable += taxable;
      cur.cgst += cgst;
      cur.sgst += sgst;
      cur.totalTax += totalTax;
      slabBuckets.set(key, cur);
    }

    const invoicedBookingCodes = new Set<string>();
    const invoicedWalkInIds = new Set<string>();

    // 1. Real persisted invoices (issued / draft, non-void)
    for (const inv of snapshot.invoices) {
      if (hotelId !== "all" && inv.hotelId !== hotelId) continue;
      const dateKey = inv.invoiceDate
        ? inv.invoiceDate.slice(0, 10)
        : dashboardDateKey(inv.createdAt);
      if (dateKey < dateRange.startDate || dateKey > dateRange.endDate) continue;

      if (inv.bookingCode) invoicedBookingCodes.add(inv.bookingCode.trim().toLowerCase());
      if (inv.walkInId) invoicedWalkInIds.add(inv.walkInId);

      const isCorporate = inv.guestGstin.trim().length > 0;
      if (invoiceTypeFilter === "corporate" && !isCorporate) continue;
      if (invoiceTypeFilter === "guest" && isCorporate) continue;

      const rate = inv.gstAmount > 0 ? inv.gstRate : 0;
      const { key: slabKey } = slabMeta(rate, inv.sacCode || defaultSac);
      if (slabFilter !== "all" && slabFilter !== slabKey) continue;

      const taxable = Math.round(inv.subtotal);
      const totalTax = Math.round(inv.gstAmount);
      const cgst =
        inv.cgstAmount > 0 || inv.sgstAmount > 0
          ? Math.round(inv.cgstAmount)
          : Math.round(totalTax / 2);
      const sgst =
        inv.cgstAmount > 0 || inv.sgstAmount > 0
          ? Math.round(inv.sgstAmount)
          : Math.max(0, totalTax - cgst);

      addToSlab(rate, inv.sacCode || defaultSac, taxable, cgst, sgst, cgst + sgst);

      const contactParts = [inv.hotelPhone, inv.hotelEmail].filter(Boolean);
      const charges =
        inv.lineItems.length > 0
          ? inv.lineItems.map((item) => ({
              date: inv.invoiceDate || formatInrDate(inv.createdAt),
              description: item.description,
              sacCode: inv.sacCode || defaultSac,
              quantity: String(item.quantity),
              rate: REPORT_INR.format(Math.round(item.unitRate)),
              amount: REPORT_INR.format(Math.round(item.amount)),
            }))
          : [
              {
                date: inv.invoiceDate || formatInrDate(inv.createdAt),
                description: inv.roomSummary || "Room Accommodation",
                sacCode: inv.sacCode || defaultSac,
                quantity: `${inv.nights} Night${inv.nights === 1 ? "" : "s"}`,
                rate: REPORT_INR.format(Math.round(taxable / Math.max(1, inv.nights))),
                amount: REPORT_INR.format(taxable),
              },
            ];

      invoices.push({
        number: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate || formatInrDate(inv.createdAt),
        guestName: inv.guestName,
        companyName: inv.guestGstin ? inv.guestName : inv.hotelName,
        guestAddress: inv.guestAddress || "Not provided",
        guestGstin: inv.guestGstin || "Not provided",
        guestPhoneEmail:
          [inv.guestPhone, inv.guestEmail].filter(Boolean).join(" / ") || "Not provided",
        nationalityId: inv.guestIdProof || "Not provided",
        bookingReference: inv.bookingCode,
        roomType: inv.roomSummary || "Room Stay",
        guestCount: "Guest Stay",
        checkIn: inv.checkInDate ? formatInrDate(inv.checkInDate) : "—",
        checkOut: inv.checkOutDate ? formatInrDate(inv.checkOutDate) : "—",
        totalNights: `${inv.nights} Night${inv.nights === 1 ? "" : "s"}`,
        charges,
        subtotal: REPORT_INR.format(
          Math.round(inv.roomCharges + inv.extensionCharges + inv.miscCharges) || taxable,
        ),
        corporateDiscount: REPORT_INR.format(Math.round(inv.discountAmount)),
        netTaxableValue: REPORT_INR.format(taxable),
        cgst: REPORT_INR.format(cgst),
        sgst: REPORT_INR.format(sgst),
        gstOnFood: "₹0",
        roundOff: "₹0",
        grandTotal: REPORT_INR.format(Math.round(inv.totalAmount)),
        advancePaid: REPORT_INR.format(Math.round(inv.paidAmount)),
        balanceDue: REPORT_INR.format(Math.round(inv.balanceDue)),
        amountInWords: `Rupees ${Math.round(inv.totalAmount).toLocaleString("en-IN")} Only`,
        paymentMode: inv.paymentMethod || "—",
        paymentAmount: REPORT_INR.format(Math.round(inv.paidAmount)),
        transactionId: inv.bookingCode,
        paymentReference:
          inv.paymentCollectionType === "ota_prepaid"
            ? "OTA Prepaid (External)"
            : inv.paymentMethod || "Hotel Collected",
        paymentStatus: inv.balanceDue <= 0.01 ? "Settled" : "Balance Due",
        termsAndConditions: inv.termsAndConditions || snapshot.gstSettings.termsAndConditions,
        footerText: inv.footerText || snapshot.gstSettings.defaultFooter,
        hotelName: inv.hotelName,
        hotelAddress: inv.hotelAddress,
        hotelContact: contactParts.join(" | "),
        hotelGstin: inv.hotelGstin,
        sacCode: inv.sacCode || defaultSac,
      });
    }

    // 2. Active bookings not yet invoiced (using their exact stored roomTariff & gstAmount)
    const uninvoicedReservations = snapshot.reservations.filter((r) => {
      if (r.status === "cancelled") return false;
      if (hotelId !== "all" && r.hotelId !== hotelId) return false;
      const created = dashboardDateKey(r.createdAt);
      if (created < dateRange.startDate || created > dateRange.endDate) return false;
      if (r.walkInId && invoicedWalkInIds.has(r.walkInId)) return false;
      if (invoicedBookingCodes.has(r.bookingCode.trim().toLowerCase())) return false;
      if (invoiceTypeFilter === "corporate") return false;
      return true;
    });

    for (const res of uninvoicedReservations) {
      const nights = diffDaysInclusive(res.checkInDate, res.checkOutDate);
      const storedRoomGst = Math.max(0, res.gstAmount);
      const storedMiscGst = Math.max(0, res.miscGstTotal);
      const taxTotal = Math.round(storedRoomGst + storedMiscGst);
      const taxable = Math.max(0, Math.round(res.totalPayable - taxTotal));
      const inferredRate =
        taxTotal <= 0
          ? 0
          : res.roomTariff > 0 && storedRoomGst > 0
            ? Math.round((storedRoomGst / res.roomTariff) * 100)
            : taxable > 0
              ? Math.round((taxTotal / taxable) * 100)
              : 0;

      const { key: slabKey } = slabMeta(inferredRate, defaultSac);
      if (slabFilter !== "all" && slabFilter !== slabKey) continue;

      const cgst = Math.round(taxTotal / 2);
      const sgst = Math.max(0, taxTotal - cgst);

      addToSlab(inferredRate, defaultSac, taxable, cgst, sgst, cgst + sgst);

      invoices.push({
        number: `INV-${res.bookingCode}`,
        invoiceDate: formatInrDate(res.createdAt),
        guestName: res.guestName,
        companyName: res.hotelName,
        guestAddress: "Not provided",
        guestGstin: "Not provided",
        guestPhoneEmail:
          [res.guestPhone, res.guestEmail].filter(Boolean).join(" / ") || "Not provided",
        nationalityId: "Not provided",
        bookingReference: res.bookingCode,
        roomType: `${res.categoryName} (Room ${res.roomNumber})`,
        guestCount: "Guest Stay",
        checkIn: formatInrDate(res.checkInDate),
        checkOut: formatInrDate(res.checkOutDate),
        totalNights: `${nights} Night${nights === 1 ? "" : "s"}`,
        charges: [
          {
            date: formatInrDate(res.checkInDate),
            description: `${res.categoryName} accommodation`,
            sacCode: defaultSac,
            quantity: `${nights} Night${nights === 1 ? "" : "s"}`,
            rate: REPORT_INR.format(Math.round(taxable / Math.max(1, nights))),
            amount: REPORT_INR.format(taxable),
          },
        ],
        subtotal: REPORT_INR.format(taxable),
        corporateDiscount: "₹0",
        netTaxableValue: REPORT_INR.format(taxable),
        cgst: REPORT_INR.format(cgst),
        sgst: REPORT_INR.format(sgst),
        gstOnFood: "₹0",
        roundOff: "₹0",
        grandTotal: REPORT_INR.format(Math.round(res.totalPayable)),
        advancePaid: REPORT_INR.format(Math.round(res.advanceAmount)),
        balanceDue: REPORT_INR.format(Math.round(res.dueAmount)),
        amountInWords: `Rupees ${Math.round(res.totalPayable).toLocaleString("en-IN")} Only`,
        paymentMode: res.paymentLabel,
        paymentAmount: REPORT_INR.format(Math.round(res.advanceAmount)),
        transactionId: res.bookingCode,
        paymentReference: res.paymentLabel,
        paymentStatus: res.isPendingPayment ? "Pending" : "Settled",
        termsAndConditions: snapshot.gstSettings.termsAndConditions,
        footerText: snapshot.gstSettings.defaultFooter,
        sacCode: defaultSac,
      });
    }

    const sortedSlabs = Array.from(slabBuckets.entries()).sort(([, a], [, b]) => a.rate - b.rate);
    const rows = sortedSlabs.map(([, s]) => [
      s.label,
      REPORT_INR.format(s.taxable),
      REPORT_INR.format(s.cgst),
      REPORT_INR.format(s.sgst),
      REPORT_INR.format(s.totalTax),
    ]);

    const slabOptions = Array.from(
      new Set([
        "0",
        "5",
        "12",
        "18",
        ...Array.from(slabBuckets.keys()),
      ]),
    ).sort((a, b) => Number(a) - Number(b));

    return { rows, invoices, slabOptions };
  }, [
    snapshot.invoices,
    snapshot.reservations,
    snapshot.gstSettings,
    hotelId,
    dateRange,
    slabFilter,
    invoiceTypeFilter,
  ]);

  if (!snapshot.authorized) {
    return (
      <ReportPermissionDenied
        title={kind === "payment" ? "Payment Reports" : "GST Reports"}
      />
    );
  }

  const hotelSelect = (
    <Select
      aria-label="Filter by hotel"
      value={hotelId}
      onChange={(e) => setHotelId(e.target.value)}
      className={REPORT_SELECT_CLASS}
    >
      <option value="all">All Hotels</option>
      {snapshot.hotels.map((h) => (
        <option key={h.id} value={h.id}>
          {h.name}
        </option>
      ))}
    </Select>
  );

  const periodSelect = (
    <>
      <Select
        aria-label="Filter by date range"
        value={period}
        onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
        className={REPORT_SELECT_CLASS}
      >
        <option value="today">Today</option>
        <option value="7d">Last 7 Days</option>
        <option value="30d">Last 30 Days</option>
        <option value="month">This Month</option>
        <option value="custom">Custom Range</option>
      </Select>
      {period === "custom" ? (
        <DateRangeInputs
          startDate={customStart}
          endDate={customEnd}
          onStartChange={setCustomStart}
          onEndChange={setCustomEnd}
        />
      ) : null}
    </>
  );

  function handleExport() {
    const suffix = `${dateRange.startDate}_to_${dateRange.endDate}`;
    if (kind === "payment") {
      downloadReportCsv(
        `payment-report-${suffix}.csv`,
        ["Payment Mode", "Transactions", "Gross Collected", "Refunds", "Net Settled"],
        paymentData.rows,
      );
    } else {
      downloadReportCsv(
        `gstr1-report-${suffix}.csv`,
        ["Tax Slab & HSN", "Taxable Value", "CGST", "SGST", "Total Tax"],
        gstData.rows,
      );
    }
  }

  return (
    <main className="min-h-screen bg-surface px-gutter-lg py-gutter-xl sm:px-gutter-2xl">
      <div className="mx-auto flex max-w-6xl flex-col gap-gutter-xl">
        {kind === "payment" ? (
          <>
            <ReportHeader
              title="Payment Reports"
              subtitle="Mode-wise collection reconciliation across UPI, EDC Card, Cash, and OTA settlements."
              onExport={handleExport}
            />
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by payment mode"
                    value={modeFilter}
                    onChange={(e) => setModeFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Payment Modes</option>
                    <option value="upi">UPI / Gateway</option>
                    <option value="card">EDC Card Terminals</option>
                    <option value="cash">Cash Counter</option>
                    <option value="ota">OTA Virtual Card / Payout</option>
                  </Select>
                  <Select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Statuses</option>
                    <option value="captured">Captured / Settled</option>
                    <option value="pending">Pending</option>
                    <option value="refunded">Refunded</option>
                    <option value="failed">Failed</option>
                  </Select>
                </>
              }
              columns={["Payment Mode", "Transactions", "Gross Collected", "Refunds", "Net Settled"]}
              rows={paymentData.rows}
              highlightLastColumn
              emptyText="No payment transactions found for the selected filters."
              footer={
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="text-xs text-on-surface-muted">
                    {paymentData.filtered.length} transaction(s) recorded
                  </span>
                  <div className="flex items-center gap-gutter-sm">
                    <Button href="/dashboard/invoices" variant="secondary" size="sm" className="cursor-pointer">
                      Applicable Invoices
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowDetails((prev) => !prev)}
                      className="cursor-pointer"
                    >
                      {showDetails ? "Hide Transactions" : "View Detailed Transactions"}
                    </Button>
                  </div>
                </div>
              }
            />
            {showDetails ? (
              <ReportTableCard
                filters={<span className="text-sm font-medium text-on-surface">Payment Transaction Ledger</span>}
                columns={["Date", "Booking", "Guest", "Hotel", "Mode", "Amount", "Status"]}
                rows={paymentData.filtered.map((p) => [
                  formatInrDate(p.createdAt),
                  p.bookingCode,
                  p.guestName,
                  p.hotelName,
                  p.method.toUpperCase(),
                  REPORT_INR.format(p.amount),
                  p.status,
                ])}
                emptyText="No transactions match the selected filters."
              />
            ) : null}
          </>
        ) : (
          <>
            <ReportHeader
              title="GST Reports"
              subtitle={`GSTR-1 tax slab summary (HSN 996311) with CGST & SGST totals for ${propertyLabel}.`}
              onExport={handleExport}
              exportLabel="Export GSTR-1"
              exportVariant="primary"
              extraAction={
                <Button href="/dashboard/invoices" variant="secondary" size="md" className="h-10 cursor-pointer">
                  All Invoices
                </Button>
              }
            />
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by tax slab"
                    value={slabFilter}
                    onChange={(e) => setSlabFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Tax Slabs</option>
                    {gstData.slabOptions.map((slab) => (
                      <option key={slab} value={slab}>
                        {slab === "0" ? "0% Non-GST / Exempt" : `${slab}% GST Slab`}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by invoice type"
                    value={invoiceTypeFilter}
                    onChange={(e) => setInvoiceTypeFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Invoice Types</option>
                    <option value="guest">Guest Folios</option>
                    <option value="corporate">Corporate / B2B</option>
                  </Select>
                </>
              }
              columns={["Tax Slab & HSN", "Taxable Value", "CGST", "SGST", "Total Tax"]}
              rows={gstData.rows}
              highlightLastColumn
              emptyText="No taxable bookings found for the selected filters."
              footer={
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="text-xs text-on-surface-muted">
                    {gstData.invoices.length} applicable invoice(s) in range
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="cursor-pointer"
                  >
                    {showDetails ? "Hide Applicable Invoices" : "View & Download Invoices"}
                  </Button>
                </div>
              }
            />
            {showDetails ? (
              <section className="overflow-hidden rounded-card border border-border bg-surface-card">
                <div className="border-b border-border px-gutter-xl py-gutter-lg">
                  <h2 className="font-section text-section-heading text-on-surface">
                    Applicable GST Invoices
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="border-b border-border bg-surface text-xs text-on-surface-muted">
                      <tr>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium">Invoice #</th>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium">Guest</th>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium">Booking</th>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium">Taxable</th>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium">CGST + SGST</th>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium">Grand Total</th>
                        <th className="whitespace-nowrap px-gutter-xl py-gutter-md text-right font-medium">
                          Download
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {gstData.invoices.length > 0 ? (
                        gstData.invoices.map((inv) => (
                          <tr key={inv.number} className="text-sm hover:bg-surface/40">
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium text-on-surface">
                              {inv.number}
                            </td>
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md text-on-surface">
                              {inv.guestName}
                            </td>
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md text-on-surface-muted">
                              {inv.bookingReference}
                            </td>
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md tabular-nums text-on-surface">
                              {inv.netTaxableValue}
                            </td>
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md tabular-nums text-on-surface">
                              {inv.cgst} + {inv.sgst}
                            </td>
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md font-medium tabular-nums text-primary">
                              {inv.grandTotal}
                            </td>
                            <td className="whitespace-nowrap px-gutter-xl py-gutter-md text-right">
                              <InvoiceFolioButton invoice={inv} />
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="px-gutter-xl py-8 text-center text-sm text-on-surface-muted">
                            No applicable invoices found for the selected filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
