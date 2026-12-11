"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Toast, type ToastVariant } from "@/components/ui/toast";
import type { HotelRecord } from "@/server/repositories/hotel-repository";

export function PropertiesClient({ initialHotels }: { initialHotels: HotelRecord[] }) {
  const [hotels, setHotels] = useState<HotelRecord[]>(initialHotels);
  const orderedHotels = useMemo(
    () =>
      [...hotels].sort((a, b) => {
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        return bTime - aTime;
      }),
    [hotels],
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: ToastVariant } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/hotels", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { hotels?: HotelRecord[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.hotels)) {
          setHotels(body.data.hotels);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  function showToast(message: string, variant: ToastVariant = "success") {
    setToast({ message, variant });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 2400);
  }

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
      showToast(updated.status === "active" ? "Property enabled" : "Property disabled", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not update property status.",
        "error",
      );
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
        <PermissionGate permission="hotels.create">
          <Link
            href="/dashboard/hotels-organisations/add"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>Add Property</span>
          </Link>
        </PermissionGate>
      </div>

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
              Click a property row to view details, or add, edit, enable, and disable properties.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="w-10 px-4 py-3 text-[13px] font-medium text-on-surface-muted">
                  <span className="sr-only">Expand</span>
                </th>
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
                  Status
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-center text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orderedHotels.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-sm text-on-surface-muted">
                    No properties registered yet. Click Add Property to create one.
                  </td>
                </tr>
              ) : (
                orderedHotels.map((hotel) => {
                  const isActive = hotel.status === "active";
                  const isExpanded = expandedId === hotel.id;
                  return (
                    <Fragment key={hotel.id}>
                      <tr
                        onClick={() => setExpandedId((current) => (current === hotel.id ? null : hotel.id))}
                        className="cursor-pointer transition-colors duration-150 hover:bg-surface"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? `Collapse ${hotel.name}` : `Expand ${hotel.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId((current) => (current === hotel.id ? null : hotel.id));
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                          >
                            <svg
                              className={`h-4 w-4 transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              aria-hidden="true"
                            >
                              <path d="m9 18 6-6-6-6" />
                            </svg>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-primary tabular-nums">
                          {hotel.code}
                        </td>
                        <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface">
                          {hotel.name}
                        </td>
                        <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                          {hotel.address || "—"}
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
                        <td
                          className="px-4 py-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PermissionGate permission="hotels.update" hotelId={hotel.id}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Link
                                href={`/dashboard/hotels-organisations/edit/${encodeURIComponent(hotel.id)}`}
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
                          </PermissionGate>
                        </td>
                      </tr>
                      {isExpanded ? (
                        <tr className="bg-surface/60">
                          <td colSpan={6} className="px-6 py-5">
                            <div className="flex flex-col gap-5 rounded-card border border-border bg-surface-card p-5">
                              <div className="flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-center md:justify-between">
                                <div className="flex items-center gap-4">
                                  {hotel.logoUrl && !brokenLogoIds[hotel.id] ? (
                                    <span className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-card border border-border bg-surface-card p-1">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={hotel.logoUrl}
                                        alt={hotel.name}
                                        onError={() =>
                                          setBrokenLogoIds((current) =>
                                            current[hotel.id] ? current : { ...current, [hotel.id]: true },
                                          )
                                        }
                                        className="max-h-full max-w-full object-contain"
                                      />
                                    </span>
                                  ) : (
                                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-card bg-primary-container text-primary">
                                      <svg
                                        className="h-5 w-5"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        aria-hidden="true"
                                      >
                                        <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
                                        <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                                        <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
                                        <path d="M10 6h4" />
                                        <path d="M10 10h4" />
                                        <path d="M10 14h4" />
                                        <path d="M10 18h4" />
                                      </svg>
                                    </span>
                                  )}
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h3 className="text-[16px] leading-6 font-semibold text-on-surface">
                                        {hotel.name}
                                      </h3>
                                      <span
                                        className={
                                          isActive
                                            ? "inline-flex items-center gap-1.5 rounded-full bg-success-container px-2.5 py-0.5 text-xs text-on-success-container"
                                            : "inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-on-surface-muted"
                                        }
                                      >
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-success" : "bg-on-surface-muted"
                                            }`}
                                          aria-hidden="true"
                                        />
                                        <span>{isActive ? "Active Property" : "Disabled Property"}</span>
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-xs text-on-surface-muted">
                                      Property Code: {hotel.code}
                                      {hotel.address ? ` • ${hotel.address}` : ""}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
                                  <span className="text-xs text-on-surface-muted">Total Rooms</span>
                                  <span className="text-[16px] leading-6 font-semibold text-on-surface tabular-nums">
                                    {hotel.totalRooms ?? 0} Rooms
                                  </span>
                                  <span className="text-xs text-on-surface-muted">
                                    {hotel.totalFloors != null ? `${hotel.totalFloors} Floors` : "Registered rooms"}
                                  </span>
                                </div>
                                <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
                                  <span className="text-xs text-on-surface-muted">Check-In / Check-Out</span>
                                  <span className="text-[16px] leading-6 font-semibold text-on-surface tabular-nums">
                                    {hotel.checkInTime || "—"} / {hotel.checkOutTime || "—"}
                                  </span>
                                  <span className="text-xs text-on-surface-muted">Default property timings</span>
                                </div>
                                <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
                                  <span className="text-xs text-on-surface-muted">GSTIN &amp; Tax Profile</span>
                                  <span className="text-[15px] leading-[22px] font-medium text-on-surface tabular-nums">
                                    {hotel.gstNumber || "—"}
                                  </span>
                                  <span className="text-xs text-on-surface-muted">GST registration</span>
                                </div>
                                <div className="flex flex-col gap-1 rounded-control border border-border bg-surface p-4">
                                  <span className="text-xs text-on-surface-muted">Primary Contact</span>
                                  <span className="text-[15px] leading-[22px] font-medium text-on-surface">
                                    {hotel.phone || "—"}
                                  </span>
                                  <span className="text-xs text-on-surface-muted">{hotel.email}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.variant}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}
