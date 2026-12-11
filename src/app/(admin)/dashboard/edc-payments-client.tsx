"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

export type EdcPaymentRow = {
  id: string;
  hotelId?: string;
  hotel: string;
  reference: string;
  method: string;
  amount: string;
  status: string;
};

type HotelOption = {
  id: string;
  name: string;
};

export function EdcPaymentsClient({
  rows,
  hotels = [],
}: {
  rows: EdcPaymentRow[];
  hotels?: HotelOption[];
}) {
  const [hotelFilter, setHotelFilter] = useState(
    () => pickDefaultVConventionHotelId(hotels) || "all",
  );

  const filteredRows = useMemo(
    () =>
      hotelFilter === "all"
        ? rows
        : rows.filter((row) => row.hotelId === hotelFilter),
    [hotelFilter, rows],
  );

  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface-card">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-border p-gutter-lg">
        <Select
          aria-label="Filter by Organisation"
          value={hotelFilter}
          onChange={(e) => setHotelFilter(e.target.value)}
          wrapperClassName="relative min-w-52"
          className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
          iconClassName="w-4 h-4 right-3"
        >
          <option value="all">All Organisations</option>
          {hotels.map((hotel) => (
            <option key={hotel.id} value={hotel.id}>
              {displayHotelName(hotel.name)}
            </option>
          ))}
        </Select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead className="border-b border-border bg-surface">
            <tr>
              {["Hotel", "RRN / Booking Reference", "Payment Method", "Amount", "Status"].map(
                (column) => (
                  <th
                    key={column}
                    scope="col"
                    className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                      column === "Amount" ? "text-right" : ""
                    }`}
                  >
                    {column}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredRows.length > 0 ? (
              filteredRows.map((transaction) => (
                <tr key={transaction.id} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                    {transaction.hotel}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                    {transaction.reference}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                    {transaction.method}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right font-label text-label-md text-on-surface">
                    {transaction.amount}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                    <span
                      className={`inline-flex rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${
                        transaction.status === "Captured"
                          ? "bg-success-container text-on-success-container"
                          : transaction.status === "Failed" || transaction.status === "Cancelled"
                            ? "bg-error-container text-on-error-container"
                            : "bg-warning-container text-on-warning-container"
                      }`}
                    >
                      {transaction.status}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                  No electronic or EDC transactions recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
