"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

type ShiftOption = {
  value: string;
  label: string;
};

const FALLBACK_SHIFT_OPTIONS: ShiftOption[] = [
  { value: "morning", label: "Morning (07:00 – 15:00)" },
  { value: "evening", label: "Evening (15:00 – 23:00)" },
  { value: "night", label: "Night (23:00 – 07:00)" },
];

export type PersistedCashCollection = {
  id: string;
  hotelId: string;
  hotelName: string;
  shift: string;
  cashierName: string;
  previousCashierName: string;
  openingBalance: number;
  cashCollected: number;
  closingBalance: number;
  status: string;
  createdAt: string;
};

type HotelOption = {
  id: string;
  name: string;
};

type HandoverForm = {
  hotelId: string;
  shift: string;
  cashierName: string;
  openingBalance: string;
};

function formatCurrency(amount: number) {
  const formattedAmount = Math.abs(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return amount < 0 ? `-₹${formattedAmount}` : `₹${formattedAmount}`;
}

export function CashCollectionsClient({
  initialCollections = [],
  hotels = [],
}: {
  initialCollections?: PersistedCashCollection[];
  hotels?: HotelOption[];
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [collections, setCollections] = useState<PersistedCashCollection[]>(initialCollections);
  const [shiftOptions, setShiftOptions] = useState<ShiftOption[]>(FALLBACK_SHIFT_OPTIONS);
  const [hotelFilter, setHotelFilter] = useState(
    () => pickDefaultVConventionHotelId(hotels) || "all",
  );

  useEffect(() => {
    let active = true;
    fetch("/api/dropdown-settings?key=shift_window&activeOnly=true", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          body: {
            ok?: boolean;
            data?: { options?: Array<{ label?: string; value?: string }> };
          } | null,
        ) => {
          if (!active || !body?.ok || !Array.isArray(body.data?.options)) return;
          const valid = body.data.options
            .filter(
              (opt): opt is { label: string; value: string } =>
                typeof opt.label === "string" &&
                opt.label.trim().length > 0 &&
                typeof opt.value === "string" &&
                opt.value.trim().length > 0,
            )
            .map((opt) => ({ value: opt.value.trim(), label: opt.label.trim() }));
          if (valid.length > 0) {
            setShiftOptions(valid);
          }
        },
      )
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const filteredCollections = useMemo(
    () =>
      hotelFilter === "all"
        ? collections
        : collections.filter((item) => item.hotelId === hotelFilter),
    [collections, hotelFilter],
  );
  const totalPages = Math.max(1, Math.ceil(filteredCollections.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedCollections = useMemo(
    () => filteredCollections.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredCollections, pageSize, safePage],
  );
  const [form, setForm] = useState<HandoverForm>({
    hotelId: pickDefaultVConventionHotelId(hotels) || hotels[0]?.id || "",
    shift: "",
    cashierName: "",
    openingBalance: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function openDialog() {
    setForm({
      hotelId:
        hotelFilter !== "all"
          ? hotelFilter
          : pickDefaultVConventionHotelId(hotels) || hotels[0]?.id || "",
      shift: "",
      cashierName: "",
      openingBalance: "",
    });
    setFormError(null);
    setNotice(null);
    dialogRef.current?.showModal();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.hotelId) {
      setFormError("Select a hotel before recording the handover.");
      return;
    }
    if (!form.shift) {
      setFormError("Select a shift before recording the handover.");
      return;
    }
    if (!form.cashierName.trim()) {
      setFormError("Enter the cashier name.");
      return;
    }
    const openingBalance = Number(form.openingBalance);
    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      setFormError("Enter a valid, non-negative opening balance.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const response = await fetch("/api/cash-collections", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: form.hotelId,
          shift: shiftOptions.find((opt) => opt.value === form.shift)?.label ?? form.shift,
          cashierName: form.cashierName.trim(),
          openingBalance,
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: {
          collection: Omit<PersistedCashCollection, "hotelName">;
          verifiedPrevious?: Omit<PersistedCashCollection, "hotelName"> | null;
        };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error?.message || "Unable to save cash handover.");
      }

      const hotelName = hotels.find((h) => h.id === form.hotelId)?.name ?? "Hotel";
      const createdRow: PersistedCashCollection = { ...body.data.collection, hotelName };
      const verifiedPrev = body.data.verifiedPrevious;

      setCollections((prev) => [
        createdRow,
        ...prev.map((item) =>
          verifiedPrev && item.id === verifiedPrev.id
            ? { ...verifiedPrev, hotelName: item.hotelName }
            : item,
        ),
      ]);
      setNotice(
        verifiedPrev
          ? `Handover recorded for ${form.cashierName.trim()}. Previous shift closed with closing balance ${formatCurrency(verifiedPrev.closingBalance)} and cash collected ${formatCurrency(verifiedPrev.cashCollected)}.`
          : `Handover recorded for ${form.cashierName.trim()}.`,
      );
      dialogRef.current?.close();
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save cash handover.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-title text-page-title text-on-surface">Cash Collections</h1>
            <p className="max-w-3xl font-body text-body-md text-on-surface-muted">
              Shift-wise front desk cash drawer balances and handover verification. Cash collected
              is calculated automatically from opening and closing balances.
            </p>
          </div>
          <PermissionGate permission={["cash_collections.create", "payments_gst_invoices.create"]}>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={openDialog}
              disabled={hotels.length === 0}
              className="h-12"
            >
              Record Handover
            </Button>
          </PermissionGate>
        </header>

        {notice ? (
          <p
            role="status"
            className="rounded-control bg-success-container px-gutter-lg py-gutter-md text-sm text-on-success-container"
          >
            {notice}
          </p>
        ) : null}

        <section className="overflow-hidden rounded-card border border-border bg-surface-card">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-border p-gutter-lg">
            <Select
              aria-label="Filter by Organisation"
              value={hotelFilter}
              onChange={(e) => {
                setHotelFilter(e.target.value);
                setPage(1);
              }}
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
                  {[
                    "Hotel",
                    "Shift",
                    "Cashier",
                    "Opening Balance",
                    "Cash Collected",
                    "Closing Balance",
                    "Status",
                  ].map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted"
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedCollections.length > 0 ? (
                  paginatedCollections.map((collection) => (
                    <tr key={collection.id} className="hover:bg-surface">
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                        {collection.hotelName}
                      </td>
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                        {collection.shift}
                      </td>
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                        {collection.cashierName}
                      </td>
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                        {formatCurrency(collection.openingBalance)}
                      </td>
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                        {collection.status === "Verified"
                          ? formatCurrency(collection.cashCollected)
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                        {collection.status === "Verified"
                          ? formatCurrency(collection.closingBalance)
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                        <span
                          className={`inline-flex rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${
                            collection.status === "Verified"
                              ? "bg-success-container text-on-success-container"
                              : "bg-warning-container text-on-warning-container"
                          }`}
                        >
                          {collection.status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted"
                    >
                      No cash drawer handovers recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredCollections.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="handovers"
          />
        </section>

        <dialog
          ref={dialogRef}
          className="m-auto w-full max-w-lg rounded-card border border-border bg-surface-card p-gutter-xl shadow-lg backdrop:bg-black/40"
        >
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
            <h2 className="font-section text-section-heading text-on-surface">
              Record Cash Drawer Handover
            </h2>
            <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
              Hotel
              <Select
                value={form.hotelId}
                onChange={(e) => setForm((prev) => ({ ...prev, hotelId: e.target.value }))}
                wrapperClassName="relative w-full"
                className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
                iconClassName="w-4 h-4 right-3"
                required
              >
                {hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {hotel.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
              Shift
              <Select
                value={form.shift}
                onChange={(e) => setForm((prev) => ({ ...prev, shift: e.target.value }))}
                wrapperClassName="relative w-full"
                className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
                iconClassName="w-4 h-4 right-3"
                required
              >
                <option value="">Select shift</option>
                {shiftOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
              Cashier Name
              <input
                type="text"
                value={form.cashierName}
                onChange={(e) => setForm((prev) => ({ ...prev, cashierName: e.target.value }))}
                className={controlClass}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
              Opening Balance (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.openingBalance}
                onChange={(e) => setForm((prev) => ({ ...prev, openingBalance: e.target.value }))}
                className={controlClass}
                required
              />
            </label>
            {formError ? (
              <p role="alert" className="text-sm text-error">
                {formError}
              </p>
            ) : null}
            <div className="flex justify-end gap-gutter-md">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => dialogRef.current?.close()}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={saving}>
                {saving ? "Saving..." : "Save Handover"}
              </Button>
            </div>
          </form>
        </dialog>
      </div>
    </main>
  );
}
