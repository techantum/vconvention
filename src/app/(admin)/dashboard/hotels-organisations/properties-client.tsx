"use client";

import Link from "next/link";
import { useState } from "react";
import type { HotelRecord } from "@/server/repositories/hotel-repository";

export function PropertiesClient({ initialHotels }: { initialHotels: HotelRecord[] }) {
  const [hotels, setHotels] = useState<HotelRecord[]>(initialHotels);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2400);
  }

  const featured = hotels.find((hotel) => hotel.status === "active") ?? hotels[0] ?? null;

  async function toggleStatus(hotel: HotelRecord) {
    const nextStatus = hotel.status === "active" ? "inactive" : "active";
    setBusyId(hotel.id);
    try {
      const response = await fetch(`/api/hotels/${encodeURIComponent(hotel.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { hotel?: HotelRecord };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.hotel) {
        throw new Error(body.error?.message ?? "Could not update property status.");
      }

      const updated = body.data.hotel;
      setHotels((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      showToast(updated.status === "active" ? "Property enabled" : "Property disabled");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update property status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Hotels / Organisations
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Manage property profile, contact details, and operational status.
          </p>
        </div>
        <Link
          href="/dashboard/add-edit-property"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          <span>Add Property</span>
        </Link>
      </div>

      {featured ? (
        <section
          aria-label="Active Property Overview"
          className="flex flex-col gap-6 rounded-card border border-border bg-surface-card p-6"
        >
          <header className="flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-card bg-primary-container text-primary">
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
                  <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                  <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
                  <path d="M10 6h4" />
                  <path d="M10 10h4" />
                  <path d="M10 14h4" />
                  <path d="M10 18h4" />
                </svg>
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
                    {featured.name}
                  </h2>
                  <span
                    className={
                      featured.status === "active"
                        ? "inline-flex items-center gap-1.5 rounded-full bg-success-container px-2.5 py-0.5 text-xs text-on-success-container"
                        : "inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-on-surface-muted"
                    }
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        featured.status === "active" ? "bg-success" : "bg-on-surface-muted"
                      }`}
                      aria-hidden="true"
                    />
                    <span>{featured.status === "active" ? "Active Property" : "Disabled Property"}</span>
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-on-surface-muted">
                  Property Code: {featured.code}
                  {featured.address ? ` • ${featured.address}` : ""}
                </p>
              </div>
            </div>
            <Link
              href={`/dashboard/add-edit-property?id=${encodeURIComponent(featured.id)}`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-card px-4 text-[13px] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted"
            >
              <svg
                className="h-4 w-4 text-on-surface-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              </svg>
              <span>Edit Property</span>
            </Link>
          </header>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
              <span className="text-xs text-on-surface-muted">Total Properties</span>
              <span className="text-[18px] leading-6 font-semibold text-on-surface tabular-nums">
                {hotels.length}
              </span>
              <span className="text-xs text-on-surface-muted">Registered organisations</span>
            </div>
            <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
              <span className="text-xs text-on-surface-muted">Active Properties</span>
              <span className="text-[18px] leading-6 font-semibold text-on-surface tabular-nums">
                {hotels.filter((item) => item.status === "active").length}
              </span>
              <span className="text-xs text-on-surface-muted">Currently enabled</span>
            </div>
            <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
              <span className="text-xs text-on-surface-muted">Location</span>
              <span className="text-[15px] leading-[22px] font-medium text-on-surface">
                {featured.address || "—"}
              </span>
              <span className="text-xs text-on-surface-muted">Primary property address</span>
            </div>
            <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
              <span className="text-xs text-on-surface-muted">Primary Contact</span>
              <span className="text-[15px] leading-[22px] font-medium text-on-surface">
                {featured.phone || "—"}
              </span>
              <span className="text-xs text-on-surface-muted">{featured.email}</span>
            </div>
          </div>
        </section>
      ) : null}

      <section
        aria-label="Registered Properties"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
              Registered Properties
            </h2>
            <p className="text-xs text-on-surface-muted">
              Add, edit, enable, or disable hotel properties.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Code
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Hotel Name
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Location
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Email
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Phone
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Status
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {hotels.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-sm text-on-surface-muted">
                    No properties registered yet. Click Add Property to create one.
                  </td>
                </tr>
              ) : (
                hotels.map((hotel) => {
                  const isActive = hotel.status === "active";
                  return (
                    <tr key={hotel.id} className="transition-colors duration-150 hover:bg-surface">
                      <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-primary tabular-nums">
                        {hotel.code}
                      </td>
                      <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface">
                        {hotel.name}
                      </td>
                      <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                        {hotel.address || "—"}
                      </td>
                      <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface">{hotel.email}</td>
                      <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface tabular-nums">
                        {hotel.phone || "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={
                            isActive
                              ? "inline-flex items-center gap-1.5 rounded-full bg-success-container px-2.5 py-1 text-xs text-on-success-container"
                              : "inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs text-on-surface-muted"
                          }
                        >
                          {isActive ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/dashboard/add-edit-property?id=${encodeURIComponent(hotel.id)}`}
                            className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === hotel.id}
                            onClick={() => void toggleStatus(hotel)}
                            className="h-8 rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted disabled:opacity-60"
                          >
                            {isActive ? "Disable" : "Enable"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {toast ? (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-control border border-border bg-on-surface px-4 py-3 text-[13px] font-medium text-surface-card shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}
