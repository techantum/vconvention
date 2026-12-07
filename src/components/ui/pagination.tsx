"use client";

import { useState } from "react";

type PaginationProps = {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextPageSize: number) => void;
  pageSizeOptions?: readonly number[];
  itemLabel?: string;
};

function buildPageNumbers(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];

  if (currentPage > 3) {
    pages.push("ellipsis");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }

  if (currentPage < totalPages - 2) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);
  return pages;
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50],
  itemLabel = "items",
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = buildPageNumbers(safePage, totalPages);
  const [rowsDropdownOpen, setRowsDropdownOpen] = useState(false);

  return (
    <nav
      aria-label="Pagination"
      className="px-gutter-xl py-gutter-md border-t border-border flex flex-wrap items-center justify-between gap-gutter-md"
    >
      <div className="flex flex-wrap items-center gap-gutter-md">
        <p className="font-supporting text-supporting-sm text-on-surface-muted">
          Showing{" "}
          <span className="font-medium text-on-surface tabular-nums">{startItem}</span>–
          <span className="font-medium text-on-surface tabular-nums">{endItem}</span> of{" "}
          <span className="font-medium text-on-surface tabular-nums">{totalItems}</span>{" "}
          {itemLabel}
        </p>

        {onPageSizeChange ? (
          <label className="inline-flex items-center gap-gutter-sm font-supporting text-supporting-sm text-on-surface-muted">
            <span>Rows:</span>
            <span className="relative inline-flex items-center">
              <select
                aria-label="Rows per page"
                aria-expanded={rowsDropdownOpen}
                value={pageSize}
                onMouseDown={() => setRowsDropdownOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
                    setRowsDropdownOpen(true);
                  } else if (e.key === "Escape" || e.key === "Tab") {
                    setRowsDropdownOpen(false);
                  }
                }}
                onChange={(e) => {
                  setRowsDropdownOpen(false);
                  onPageSizeChange(Number(e.target.value));
                }}
                onBlur={() => setRowsDropdownOpen(false)}
                style={{ backgroundImage: "none" }}
                className="appearance-none h-8 pl-2.5 pr-7 rounded-control bg-surface-card text-on-surface border border-border font-supporting text-supporting-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <svg
                className={`w-3.5 h-3.5 text-on-surface-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${
                  rowsDropdownOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </label>
        ) : null}
      </div>

      <div className="inline-flex items-center gap-gutter-xs">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted disabled:opacity-50 disabled:cursor-not-allowed font-supporting text-supporting-sm"
        >
          Previous
        </button>

        {pageNumbers.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              aria-hidden="true"
              className="px-1.5 font-supporting text-supporting-sm text-on-surface-muted"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              aria-current={entry === safePage ? "page" : undefined}
              onClick={() => onPageChange(entry)}
              className={
                entry === safePage
                  ? "h-8 min-w-[32px] px-2 rounded-control bg-primary text-on-primary font-label text-supporting-sm tabular-nums"
                  : "h-8 min-w-[32px] px-2 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm tabular-nums"
              }
            >
              {entry}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted disabled:opacity-50 disabled:cursor-not-allowed font-supporting text-supporting-sm"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
