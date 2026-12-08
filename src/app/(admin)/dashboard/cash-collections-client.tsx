"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";

const CASH_COLLECTIONS_STORAGE_KEY = "vconvention-cash-collections";
const CASH_COLLECTIONS_CHANGE_EVENT = "vconvention-cash-collections-change";
const buttonClass =
  "inline-flex h-10 items-center justify-center rounded-control bg-primary px-gutter-lg font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-gutter-lg font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

const shiftLabels = {
  morning: "Morning (07:00 – 15:00)",
  evening: "Evening (15:00 – 23:00)",
  night: "Night (23:00 – 07:00)",
} as const;

type Shift = keyof typeof shiftLabels;
type HandoverStatus = "Drawer Open" | "Verified";
type CashCollection = {
  id: number;
  shift: string;
  cashierName: string;
  previousCashierName: string;
  openingBalance: string;
  cashCollected: string;
  closingBalance: string;
  status: HandoverStatus;
};
type HandoverForm = {
  shift: Shift | "";
  cashierName: string;
  previousClosingBalance: string;
  previousCashierName: string;
};
type CashCollectionsSnapshot = {
  collections: readonly CashCollection[];
  error: string | null;
  loaded: boolean;
};

function isShift(value: string): value is Shift {
  return value === "morning" || value === "evening" || value === "night";
}

const initialCollections: CashCollection[] = [
  {
    id: 1,
    shift: "Morning (07:00 – 15:00)",
    cashierName: "Divya K.",
    previousCashierName: "—",
    openingBalance: "₹10,000",
    cashCollected: "₹18,450",
    closingBalance: "₹28,450",
    status: "Drawer Open",
  },
  {
    id: 2,
    shift: "Night (01 Dec)",
    cashierName: "Arun P.",
    previousCashierName: "—",
    openingBalance: "₹10,000",
    cashCollected: "₹6,400",
    closingBalance: "₹16,400",
    status: "Verified",
  },
];

const SERVER_CASH_COLLECTIONS_SNAPSHOT: CashCollectionsSnapshot = {
  collections: initialCollections,
  error: null,
  loaded: false,
};

let lastStoredCollections: string | null | undefined;
let cachedCashCollectionsSnapshot: CashCollectionsSnapshot | null = null;
let cashCollectionsStorageUnavailable = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCashCollection(value: unknown): value is CashCollection {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    Number.isInteger(value.id) &&
    typeof value.shift === "string" &&
    typeof value.cashierName === "string" &&
    typeof value.previousCashierName === "string" &&
    typeof value.openingBalance === "string" &&
    typeof value.cashCollected === "string" &&
    typeof value.closingBalance === "string" &&
    (value.status === "Drawer Open" || value.status === "Verified")
  );
}

function getCashCollectionsSnapshot(): CashCollectionsSnapshot {
  if (cashCollectionsStorageUnavailable && cachedCashCollectionsSnapshot) {
    return cachedCashCollectionsSnapshot;
  }

  try {
    const storedValue = window.localStorage.getItem(CASH_COLLECTIONS_STORAGE_KEY);
    if (storedValue === lastStoredCollections && cachedCashCollectionsSnapshot) {
      return cachedCashCollectionsSnapshot;
    }

    lastStoredCollections = storedValue;
    if (storedValue === null) {
      cachedCashCollectionsSnapshot = {
        collections: initialCollections,
        error: null,
        loaded: true,
      };
      return cachedCashCollectionsSnapshot;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(storedValue);
    } catch {
      cachedCashCollectionsSnapshot = {
        collections: initialCollections,
        error: "Saved handover records are invalid. New handovers are disabled.",
        loaded: true,
      };
      return cachedCashCollectionsSnapshot;
    }

    if (!Array.isArray(parsed)) {
      cachedCashCollectionsSnapshot = {
        collections: initialCollections,
        error: "Saved handover records are invalid. New handovers are disabled.",
        loaded: true,
      };
      return cachedCashCollectionsSnapshot;
    }

    const collections = parsed.filter(isCashCollection);
    if (collections.length !== parsed.length) {
      cachedCashCollectionsSnapshot = {
        collections: initialCollections,
        error: "Saved handover records are invalid. New handovers are disabled.",
        loaded: true,
      };
      return cachedCashCollectionsSnapshot;
    }

    cachedCashCollectionsSnapshot = { collections, error: null, loaded: true };
    return cachedCashCollectionsSnapshot;
  } catch {
    cashCollectionsStorageUnavailable = true;
    cachedCashCollectionsSnapshot = {
      collections: initialCollections,
      error: "Saved handover records could not be loaded. New handovers are disabled.",
      loaded: true,
    };
    return cachedCashCollectionsSnapshot;
  }
}

function subscribeToCashCollections(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", callback);
  window.addEventListener(CASH_COLLECTIONS_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CASH_COLLECTIONS_CHANGE_EVENT, callback);
  };
}

function saveCashCollections(collections: CashCollection[]) {
  const currentSnapshot = getCashCollectionsSnapshot();
  if (currentSnapshot.error) {
    throw new Error(currentSnapshot.error);
  }

  const storedValue = JSON.stringify(collections);
  window.localStorage.setItem(CASH_COLLECTIONS_STORAGE_KEY, storedValue);
  lastStoredCollections = storedValue;
  cachedCashCollectionsSnapshot = { collections, error: null, loaded: true };
  window.dispatchEvent(new Event(CASH_COLLECTIONS_CHANGE_EVENT));
}

const initialForm: HandoverForm = {
  shift: "",
  cashierName: "",
  previousClosingBalance: "",
  previousCashierName: "",
};

function formatCurrency(amount: number) {
  const formattedAmount = Math.abs(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return amount < 0 ? `-₹${formattedAmount}` : `₹${formattedAmount}`;
}

function parseCurrency(value: string) {
  const amount = Number(value.replace(/[^\d.-]/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

export function CashCollectionsClient() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cashCollections = useSyncExternalStore(
    subscribeToCashCollections,
    getCashCollectionsSnapshot,
    () => SERVER_CASH_COLLECTIONS_SNAPSHOT,
  );
  const collections = cashCollections.collections;
  const [form, setForm] = useState<HandoverForm>(initialForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const latestCashierName = collections[0]?.cashierName ?? "";

  function openDialog() {
    setForm({ ...initialForm, previousCashierName: latestCashierName });
    setFormError(null);
    setNotice(null);
    dialogRef.current?.showModal();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (cashCollections.error || !cashCollections.loaded) {
      setFormError(cashCollections.error ?? "Handover storage is still loading. Please try again.");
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

    const previousClosingBalance = Number(form.previousClosingBalance);
    if (!Number.isFinite(previousClosingBalance) || previousClosingBalance < 0) {
      setFormError("Enter a valid, non-negative previous closing balance.");
      return;
    }

    const [previous, ...remaining] = collections;
    let verifiedPrevious: CashCollection | undefined;
    if (previous) {
      const openingBalance = parseCurrency(previous.openingBalance);
      if (openingBalance === null) {
        setFormError(
          "The previous cashier's opening balance is invalid; the handover was not saved.",
        );
        return;
      }

      verifiedPrevious = {
        ...previous,
        status: "Verified",
        cashCollected: formatCurrency(previousClosingBalance - openingBalance),
        closingBalance: formatCurrency(previousClosingBalance),
      };
    }

    const cashierName = form.cashierName.trim();
    const newCollection: CashCollection = {
      id: collections.reduce((highestId, collection) => Math.max(highestId, collection.id), 0) + 1,
      shift: shiftLabels[form.shift],
      cashierName,
      previousCashierName: form.previousCashierName,
      openingBalance: formatCurrency(previousClosingBalance),
      cashCollected: "—",
      closingBalance: "—",
      status: "Drawer Open",
    };

    const nextCollections = [
      {
        ...newCollection,
        previousCashierName: previous?.cashierName ?? form.previousCashierName,
      },
      ...(verifiedPrevious ? [verifiedPrevious] : []),
      ...remaining,
    ];

    try {
      saveCashCollections(nextCollections);
    } catch (error) {
      console.error("Unable to save cash handover.", error);
      setFormError(
        "Handover could not be saved in this browser. Check browser storage and try again.",
      );
      return;
    }

    setNotice(
      previous
        ? `Handover recorded for ${cashierName}. The previous cashier's closing balance and cash collected were updated; status: Verified.`
        : `Handover recorded for ${cashierName}. Status: Drawer Open.`,
    );
    setFormError(null);
    dialogRef.current?.close();
  }

  return (
    <main className="flex-1 p-gutter-xl">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-title text-page-title text-on-surface">Cash Collections</h1>
            <p className="max-w-3xl font-body text-body-md text-on-surface-muted">
              Shift-wise front desk cash drawer balances and handover verification at V Convention.
            </p>
          </div>
          <button
            type="button"
            className={`${buttonClass} h-12 gap-gutter-sm`}
            onClick={openDialog}
            disabled={!cashCollections.loaded || Boolean(cashCollections.error)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
            >
              <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H20v14H5.5A2.5 2.5 0 0 1 3 16.5z" />
              <path d="M3 8h15a2 2 0 0 1 2 2v3h-5a2 2 0 0 1-2-2v-1" />
              <path d="M17 11h.01" />
            </svg>
            Record Handover
          </button>
        </header>

        <p className="rounded-control border border-info/20 bg-info-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-info-container">
          Preview only. Handover records are saved in this browser only; no server or payment
          provider is contacted.
        </p>
        {cashCollections.error ? (
          <p role="alert" className="font-supporting text-supporting-sm text-error">
            {cashCollections.error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="font-supporting text-supporting-sm text-on-surface-muted">
            {notice}
          </p>
        ) : null}

        <section className="overflow-hidden rounded-card border border-border bg-surface-card">
          <div className="flex flex-wrap items-center gap-gutter-md border-b border-border p-gutter-lg">
            <label>
              <span className="sr-only">Date range</span>
              <select className={`${controlClass} h-12 min-w-44`} defaultValue="today">
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="week">This week</option>
                <option value="month">This month</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Shift</span>
              <select className={`${controlClass} h-12 min-w-64`} defaultValue="all">
                <option value="all">All Shifts</option>
                {Object.entries(shiftLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Handover status</span>
              <select className={`${controlClass} h-12 min-w-44`} defaultValue="all">
                <option value="all">All Statuses</option>
                <option value="open">Drawer Open</option>
                <option value="verified">Verified</option>
              </select>
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] border-collapse text-left">
              <thead className="border-b border-border bg-surface">
                <tr>
                  {[
                    "Shift & Cashier",
                    "Previous Cashier",
                    "Opening / Previous Closing",
                    "Cash Collected",
                    "Closing Balance",
                    "Handover Status",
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
                {collections.map((collection) => (
                  <tr key={collection.id} className="hover:bg-surface">
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                      {collection.shift} • {collection.cashierName}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                      {collection.previousCashierName}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                      {collection.openingBalance}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                      {collection.cashCollected}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                      {collection.closingBalance}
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
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="cash-handover-title"
        className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-card border border-border bg-surface-card p-0 text-left shadow-xl backdrop:bg-on-surface/40"
      >
        <header className="flex items-start justify-between gap-gutter-md border-b border-border p-gutter-xl">
          <div>
            <h2
              id="cash-handover-title"
              className="font-section text-section-heading text-on-surface"
            >
              Record Cash Handover
            </h2>
            <p className="mt-gutter-xs font-supporting text-supporting-sm text-on-surface-muted">
              Enter the incoming cashier and previous shift closing balance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className={secondaryButtonClass}
          >
            Close
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg p-gutter-xl">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Shift
            <select
              name="shift"
              className={controlClass}
              value={form.shift}
              onChange={(event) => {
                const value = event.target.value;
                setForm((current) => ({ ...current, shift: isShift(value) ? value : "" }));
                setFormError(null);
              }}
              required
            >
              <option value="" disabled>
                Select shift
              </option>
              {Object.entries(shiftLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Cashier Name
            <input
              name="cashierName"
              type="text"
              autoComplete="name"
              className={controlClass}
              value={form.cashierName}
              onChange={(event) => {
                setForm((current) => ({ ...current, cashierName: event.target.value }));
                setFormError(null);
              }}
              required
            />
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Previous Closing Balance
            <input
              name="previousClosingBalance"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className={controlClass}
              value={form.previousClosingBalance}
              onChange={(event) => {
                setForm((current) => ({
                  ...current,
                  previousClosingBalance: event.target.value,
                }));
                setFormError(null);
              }}
              required
            />
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Previous Cashier Name
            <input
              name="previousCashierName"
              type="text"
              className={controlClass}
              value={form.previousCashierName}
              readOnly
            />
            <span className="font-supporting text-supporting-sm text-on-surface-muted">
              Automatically filled from the newest entry in the table.
            </span>
          </label>

          {formError ? (
            <p role="alert" className="font-supporting text-supporting-sm text-error">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-gutter-md">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={buttonClass}
              disabled={!cashCollections.loaded || Boolean(cashCollections.error)}
            >
              Record Handover
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
