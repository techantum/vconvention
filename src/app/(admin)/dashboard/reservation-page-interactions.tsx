"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ReservationPageInteractionsProps = {
  children: React.ReactNode;
};

const completedStatuses: Record<string, string> = {
  "Mark Ready": "Ready",
  "Approve Room": "Approved",
  "Complete Check-In": "Checked In",
  "Assign & Check-In": "Checked In",
  "Settle & Checkout": "Checked Out",
  "Complete Checkout": "Checked Out",
  "Approve Extension": "Approved",
  "Approve & Transfer": "Approved",
  "Mark Verified": "Verified",
  "Mark Refilled": "Refilled",
  "Confirm Replenishment": "Replenished",
};

const cancelledStatuses: Record<string, string> = {
  Cancel: "Cancelled",
  Void: "Voided",
  Refund: "Refunded",
  "Flag Issue": "Flagged",
};

const badgeClass =
  "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-supporting text-supporting-sm";

export function ReservationPageInteractions({ children }: ReservationPageInteractionsProps) {
  const router = useRouter();
  const [toast, setToast] = useState("");

  useEffect(() => {
    const rootElement = document.getElementById("reservation-page-content");
    if (!rootElement) return;
    const root = rootElement;

    const showToast = (message: string) => setToast(message);

    function filterRows() {
      const searchInputs = root.querySelectorAll<HTMLInputElement>('main input[type="search"]');
      const query = Array.from(searchInputs)
        .map((input) => input.value.trim().toLowerCase())
        .find(Boolean);
      const filters = Array.from(
        root.querySelectorAll<HTMLSelectElement>('main select[aria-label^="Filter by"]'),
      )
        .map((select) => ({
          value: select.value.toLowerCase(),
          label: select.selectedOptions[0]?.textContent?.trim().toLowerCase() ?? "",
        }))
        .filter(
          ({ value, label }) =>
            value &&
            value !== "all" &&
            !label.startsWith("all ") &&
            value !== "v-convention" &&
            value !== "7d",
        );

      root.querySelectorAll<HTMLTableRowElement>("main tbody tr").forEach((row) => {
        const text = row.textContent?.toLowerCase() ?? "";
        const matchesQuery = !query || text.includes(query);
        const matchesFilters = filters.every(({ value, label }) => {
          const terms = [value, label, value.replace(/-/g, " "), label.replace(/-/g, " ")];
          return terms.some((term) => term && text.includes(term));
        });
        row.style.display = matchesQuery && matchesFilters ? "" : "none";
      });
    }

    function handleInput() {
      filterRows();
    }

    function handleSubmit(event: Event) {
      if (!(event.target instanceof HTMLFormElement) || !root.contains(event.target)) return;
      event.preventDefault();
      showToast("Saved changes for V Convention");
    }

    function handleClick(event: Event) {
      if (!(event.target instanceof Element)) return;
      const toastLink = event.target.closest<HTMLAnchorElement>("a[data-preview-toast]");
      if (toastLink) {
        showToast(toastLink.dataset.previewToast ?? "");
      }

      const button = event.target.closest<HTMLButtonElement>("main button");
      if (!button || !root.contains(button) || button.type === "submit") return;
      const label = (button.textContent ?? "").replace(/\s+/g, " ").trim();
      const row = button.closest("tr");
      const badge = row?.querySelector<HTMLSpanElement>("span.rounded-full");

      if (label === "Add Guest") {
        router.push("/dashboard/add-edit-guest");
        return;
      }

      if (label === "Disable" || label === "Enable") {
        const disabling = label === "Disable";
        button.textContent = disabling ? "Enable" : "Disable";
        if (badge) {
          badge.textContent = disabling ? "Disabled" : "Active";
          badge.className = `${badgeClass} ${
            disabling
              ? "bg-surface-muted text-on-surface-muted"
              : "bg-success-container text-on-success-container"
          }`;
        }
        showToast(disabling ? "Item disabled" : "Item enabled");
        return;
      }

      if (completedStatuses[label]) {
        if (badge) {
          badge.textContent = completedStatuses[label];
          badge.className = `${badgeClass} bg-success-container text-on-success-container`;
        }
        showToast(`${label} completed`);
        return;
      }

      if (cancelledStatuses[label]) {
        if (badge) {
          badge.textContent = cancelledStatuses[label];
          badge.className = `${badgeClass} bg-error-container text-on-error-container`;
        }
        showToast(`Marked as ${cancelledStatuses[label]}`);
        return;
      }

      if (label === "Reset Form") {
        (button.closest("form") ?? root.querySelector("main form"))?.reset();
        showToast("Form reset");
        return;
      }

      const buttonGroup = button.parentElement;
      if (
        buttonGroup?.classList.contains("bg-surface-muted") &&
        buttonGroup.querySelectorAll("button").length >= 2
      ) {
        buttonGroup.querySelectorAll<HTMLButtonElement>("button").forEach((sibling) => {
          sibling.className =
            "px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md";
        });
        button.className =
          "px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-xs font-label text-label-md";
        if (/^(New|Add|Create|Invite|Post|Connect)/.test(label)) {
          root
            .querySelector("main form")
            ?.querySelectorAll<HTMLInputElement>(
              'input[type="text"], input[type="email"], input[type="tel"], input[type="number"], textarea',
            )
            .forEach((input) => {
              input.value = "";
            });
        }
        showToast(`Switched to ${label}`);
        return;
      }

      if (/^(All Rooms|Available|Occupied|Reserved|Cleaning|Maintenance)\b/.test(label)) {
        const container = button.parentElement;
        container?.querySelectorAll<HTMLButtonElement>("button").forEach((sibling) => {
          sibling.classList.remove("bg-primary", "text-on-primary");
          sibling.classList.add("bg-surface-card", "text-on-surface", "border", "border-border");
        });
        button.classList.remove("bg-surface-card", "text-on-surface", "border", "border-border");
        button.classList.add("bg-primary", "text-on-primary");
        const key = label.split(" ")[0].toLowerCase();
        root
          .querySelectorAll<HTMLElement>("main [data-room-status], main article")
          .forEach((card) => {
            card.style.display =
              key === "all" || card.textContent?.toLowerCase().includes(key) ? "" : "none";
          });
        return;
      }

      showToast(`${label} — action completed`);
    }

    root.addEventListener("input", handleInput);
    root.addEventListener("change", handleInput);
    root.addEventListener("submit", handleSubmit);
    root.addEventListener("click", handleClick);
    return () => {
      root.removeEventListener("input", handleInput);
      root.removeEventListener("change", handleInput);
      root.removeEventListener("submit", handleSubmit);
      root.removeEventListener("click", handleClick);
    };
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <>
      <div id="reservation-page-content">{children}</div>
      {toast ? (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-control border border-border bg-on-surface px-4 py-3 text-sm text-surface-card shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
