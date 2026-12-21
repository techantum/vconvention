"use client";

import { useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { InvoiceFolioButton, type InvoiceFolioData } from "./invoice-folio-button";

export type InvoiceListItem = InvoiceFolioData & {
  id: string;
  hotelId?: string;
  status: "draft" | "issued" | "void";
  gstRate: number;
};

type HotelOption = {
  id: string;
  name: string;
};

const STATUS_BADGE: Record<"draft" | "issued" | "void", { label: string; className: string }> = {
  draft: {
    label: "Draft",
    className: "bg-warning-container text-on-warning-container",
  },
  issued: {
    label: "Issued",
    className: "bg-success-container text-on-success-container",
  },
  void: {
    label: "Void",
    className: "bg-error-container text-on-error-container",
  },
};

export function InvoicesClient({
  invoices,
  hotels = [],
}: {
  invoices: InvoiceListItem[];
  hotels?: HotelOption[];
}) {
  const [search, setSearch] = useState("");
  const [hotelFilter, setHotelFilter] = useState(
    () => pickDefaultVConventionHotelId(hotels) || "all",
  );
  const [gstFilter, setGstFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [billingFilter, setBillingFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (hotelFilter !== "all" && inv.hotelId !== hotelFilter) return false;
      if (statusFilter !== "all" && inv.status !== statusFilter) return false;
      if (gstFilter !== "all") {
        const targetRate = Number(gstFilter);
        if (Math.round(inv.gstRate) !== targetRate) return false;
      }
      if (
        billingFilter === "corporate" &&
        (!inv.guestGstin || inv.guestGstin === "—" || inv.guestGstin === "Not provided")
      ) {
        return false;
      }
      if (
        billingFilter === "guest" &&
        inv.guestGstin &&
        inv.guestGstin !== "—" &&
        inv.guestGstin !== "Not provided"
      ) {
        return false;
      }
      if (q) {
        const haystack =
          `${inv.number} ${inv.guestName} ${inv.companyName} ${inv.bookingReference} ${inv.guestGstin}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [billingFilter, gstFilter, hotelFilter, invoices, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedInvoices = useMemo(
    () => filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredInvoices, pageSize, safePage],
  );

  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface-card">
      <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-lg lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block w-full lg:max-w-80">
          <span className="sr-only">Search invoices</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="pointer-events-none absolute left-gutter-md top-1/2 h-5 w-5 -translate-y-1/2 text-on-surface-muted"
          >
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.2 4.2" />
          </svg>
          <input
            className="h-12 w-full rounded-control border border-border bg-surface-card pl-11 pr-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            placeholder="Search invoice no., guest, or booking"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <div className="flex flex-wrap gap-gutter-md">
          <Select
            aria-label="Filter by Organisation"
            value={hotelFilter}
            onChange={(e) => {
              setHotelFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-44"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Organisations</option>
            {hotels.map((hotel) => (
              <option key={hotel.id} value={hotel.id}>
                {displayHotelName(hotel.name)}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Invoice status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-36"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Statuses</option>
            <option value="issued">Issued</option>
            <option value="draft">Draft</option>
            <option value="void">Void</option>
          </Select>
          <Select
            aria-label="GST slab"
            value={gstFilter}
            onChange={(e) => {
              setGstFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-36"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All GST Slabs</option>
            <option value="0">0% (No GST)</option>
            <option value="5">5%</option>
            <option value="12">12%</option>
            <option value="18">18%</option>
          </Select>
          <Select
            aria-label="Billing type"
            value={billingFilter}
            onChange={(e) => {
              setBillingFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-40"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Billing Types</option>
            <option value="guest">Guest</option>
            <option value="corporate">Corporate (GSTIN)</option>
          </Select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1160px] border-collapse text-left">
          <thead className="border-b border-border bg-surface">
            <tr>
              {[
                "Invoice No.",
                "Guest / Booking",
                "Taxable Value",
                "GST (CGST + SGST)",
                "Grand Total",
                "Status",
                "Action",
              ].map((column) => (
                <th
                  key={column}
                  scope="col"
                  className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                    column === "Action" ? "text-right" : ""
                  }`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedInvoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                  No invoices found. Click &ldquo;Generate Invoice&rdquo; to create an invoice from a booking.
                </td>
              </tr>
            ) : (
              paginatedInvoices.map((invoice) => {
                const badge = STATUS_BADGE[invoice.status] ?? STATUS_BADGE.draft;
                const isEditable = invoice.status === "draft";
                return (
                  <tr key={invoice.id} className="hover:bg-surface">
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                      <p className="font-label text-label-md text-primary">{invoice.number}</p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted">
                        {invoice.invoiceDate}
                      </p>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <p className="whitespace-nowrap font-label text-label-md text-on-surface">
                        {invoice.guestName}
                      </p>
                      <p className="whitespace-nowrap font-supporting text-supporting-sm text-on-surface-muted">
                        {invoice.bookingReference} · {invoice.roomType} · {invoice.totalNights}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                      {invoice.netTaxableValue}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                      {invoice.cgst} CGST + {invoice.sgst} SGST
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                      <p className="font-label text-label-md text-on-surface">
                        {invoice.grandTotal}
                      </p>
                      {invoice.balanceDue !== "₹0" && invoice.balanceDue !== "₹0.00" ? (
                        <p className="font-supporting text-supporting-sm text-error">
                          Due: {invoice.balanceDue}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                      <span
                        className={`inline-flex rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right">
                      <div className="flex items-center justify-end gap-gutter-sm">
                        <PermissionGate
                          permission={["invoices.update", "payments_gst_invoices.update"]}
                        >
                          {isEditable ? (
                            <Button
                              href={`/dashboard/edit-invoice?id=${encodeURIComponent(invoice.id)}`}
                              variant="secondary"
                              size="sm"
                              className="h-9 font-label text-label-md"
                              aria-label={`Edit ${invoice.number}`}
                            >
                              Edit
                            </Button>
                          ) : (
                            <Button
                              href={`/dashboard/edit-invoice?id=${encodeURIComponent(invoice.id)}`}
                              variant="secondary"
                              size="sm"
                              className="h-9 font-label text-label-md text-on-surface-muted"
                              aria-label={`Inspect locked invoice ${invoice.number}`}
                            >
                              Details
                            </Button>
                          )}
                        </PermissionGate>
                        <InvoiceFolioButton invoice={invoice} showAllActions />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={safePage}
        pageSize={pageSize}
        totalItems={filteredInvoices.length}
        onPageChange={setPage}
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
        }}
        itemLabel="invoices"
      />
    </section>
  );
}
