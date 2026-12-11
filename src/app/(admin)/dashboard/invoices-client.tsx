"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { InvoiceFolioButton, type InvoiceFolioData } from "./invoice-folio-button";

export type InvoiceListItem = InvoiceFolioData & {
  hotelId?: string;
};

type HotelOption = {
  id: string;
  name: string;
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
  const [billingFilter, setBillingFilter] = useState("all");

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (hotelFilter !== "all" && inv.hotelId !== hotelFilter) return false;
      if (billingFilter === "corporate" && (!inv.companyName || inv.companyName === "—")) {
        return false;
      }
      if (billingFilter === "guest" && inv.companyName && inv.companyName !== "—") {
        return false;
      }
      if (q) {
        const haystack = `${inv.number} ${inv.guestName} ${inv.companyName} ${inv.bookingReference}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [billingFilter, hotelFilter, invoices, search]);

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
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-gutter-md">
          <Select
            aria-label="Filter by Organisation"
            value={hotelFilter}
            onChange={(e) => setHotelFilter(e.target.value)}
            wrapperClassName="relative min-w-48"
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
            aria-label="GST slab"
            value={gstFilter}
            onChange={(e) => setGstFilter(e.target.value)}
            wrapperClassName="relative min-w-44"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All GST Slabs</option>
            <option value="5">5%</option>
            <option value="12">12%</option>
            <option value="18">18%</option>
          </Select>
          <Select
            aria-label="Billing type"
            value={billingFilter}
            onChange={(e) => setBillingFilter(e.target.value)}
            wrapperClassName="relative min-w-48"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Billing Types</option>
            <option value="guest">Guest</option>
            <option value="corporate">Corporate</option>
          </Select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-left">
          <thead className="border-b border-border bg-surface">
            <tr>
              {[
                "Invoice No.",
                "Guest / Company",
                "Taxable Value",
                "GST (CGST + SGST)",
                "Grand Total",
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
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                  No invoices found.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((invoice) => (
                <tr key={invoice.number} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-primary">
                    {invoice.number}
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <p className="whitespace-nowrap font-label text-label-md text-on-surface">
                      {invoice.guestName}
                    </p>
                    <p className="whitespace-nowrap font-supporting text-supporting-sm text-on-surface-muted">
                      {invoice.roomType} · {invoice.totalNights}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                    {invoice.netTaxableValue}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                    {invoice.gstOnFood === "₹0"
                      ? `${invoice.cgst} CGST + ${invoice.sgst} SGST`
                      : invoice.gstOnFood}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                    {invoice.grandTotal}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right">
                    <div className="flex items-center justify-end gap-gutter-sm">
                      <Button
                        href="/dashboard/edit-invoice"
                        variant="secondary"
                        size="sm"
                        className="h-9 font-label text-label-md"
                        aria-label={`Edit ${invoice.number}`}
                      >
                        Edit
                      </Button>
                      <InvoiceFolioButton invoice={invoice} />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
