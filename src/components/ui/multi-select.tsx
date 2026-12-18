"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

export type MultiSelectOption = {
  value: string;
  label: string;
  badge?: string;
  badgeClassName?: string;
  filterGroup?: string;
};

export type MultiSelectFilterOption = {
  value: string;
  label: string;
};

export type MultiSelectProps = {
  id?: string;
  "aria-label"?: string;
  options: readonly MultiSelectOption[];
  selectedValues: readonly string[];
  onChange: (nextValues: string[]) => void;
  placeholder?: string;
  allLabel?: string;
  showAllOption?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  filterOptions?: readonly MultiSelectFilterOption[];
  disabled?: boolean;
  className?: string;
};

export function MultiSelect({
  id,
  "aria-label": ariaLabel,
  options,
  selectedValues,
  onChange,
  placeholder = "Select options",
  allLabel = "All",
  showAllOption = true,
  searchable = false,
  searchPlaceholder = "Search...",
  filterOptions,
  disabled = false,
  className = "",
}: MultiSelectProps) {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterMenuOpen) return;
    function handleOutsideFilter(event: MouseEvent) {
      const target = event.target as Node | null;
      if (filterMenuRef.current && target && !filterMenuRef.current.contains(target)) {
        setFilterMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideFilter);
    return () => document.removeEventListener("mousedown", handleOutsideFilter);
  }, [filterMenuOpen]);

  const selectedSet = new Set(selectedValues);

  const filteredOptions = options.filter((opt) => {
    if (
      activeFilter !== "all" &&
      (opt.filterGroup ?? "").toLowerCase() !== activeFilter.toLowerCase()
    ) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const matchesLabel = opt.label.toLowerCase().includes(q);
      const matchesValue = opt.value.toLowerCase().includes(q);
      const matchesBadge = (opt.badge ?? "").toLowerCase().includes(q);
      if (!matchesLabel && !matchesValue && !matchesBadge) return false;
    }
    return true;
  });

  const allSelected =
    filteredOptions.length > 0 && filteredOptions.every((opt) => selectedSet.has(opt.value));
  const allOptionsSelected =
    options.length > 0 && options.every((opt) => selectedSet.has(opt.value));

  const updateMenuPosition = useCallback(() => {
    const triggerEl = wrapperRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const gap = 6;
    const viewportPadding = 8;
    const maxMenuHeight = 256;
    const totalRows = options.length + (showAllOption ? 1 : 0);
    const measuredHeight =
      listboxRef.current?.offsetHeight ?? Math.min(maxMenuHeight, totalRows * 40 + 12);
    const measuredWidth = Math.max(rect.width, listboxRef.current?.offsetWidth ?? rect.width);

    const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPadding;
    const spaceAbove = rect.top - gap - viewportPadding;
    const openUpward = spaceBelow < measuredHeight && spaceAbove > spaceBelow;

    const maxLeft = Math.max(viewportPadding, window.innerWidth - measuredWidth - viewportPadding);
    const left = Math.min(Math.max(viewportPadding, rect.left), maxLeft);

    if (openUpward) {
      setMenuStyle({
        position: "fixed",
        left,
        bottom: window.innerHeight - rect.top + gap,
        minWidth: rect.width,
        maxHeight: Math.max(120, Math.min(maxMenuHeight, spaceAbove)),
      });
    } else {
      setMenuStyle({
        position: "fixed",
        left,
        top: rect.bottom + gap,
        minWidth: rect.width,
        maxHeight: Math.max(120, Math.min(maxMenuHeight, spaceBelow)),
      });
    }
  }, [options.length, showAllOption]);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      const insideWrapper = wrapperRef.current?.contains(target) ?? false;
      const insideListbox = listboxRef.current?.contains(target) ?? false;
      if (!insideWrapper && !insideListbox) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    function handleViewportChange(event: Event) {
      if (event.type === "scroll" && listboxRef.current?.contains(event.target as Node)) {
        return;
      }
      updateMenuPosition();
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updateMenuPosition]);

  function toggleAll() {
    if (filteredOptions.length === 0) return;
    const isFiltering = activeFilter !== "all" || searchQuery.trim().length > 0;
    if (!isFiltering) {
      if (allSelected) {
        onChange([]);
      } else {
        onChange(options.map((opt) => opt.value));
      }
      return;
    }
    const next = new Set(selectedValues);
    if (allSelected) {
      for (const opt of filteredOptions) next.delete(opt.value);
    } else {
      for (const opt of filteredOptions) next.add(opt.value);
    }
    onChange(Array.from(next));
  }

  function toggleOption(value: string) {
    if (selectedSet.has(value)) {
      onChange(selectedValues.filter((v) => v !== value));
    } else {
      const nextSet = new Set(selectedValues);
      nextSet.add(value);
      // Keep canonical option order
      const ordered = options.map((o) => o.value).filter((v) => nextSet.has(v));
      for (const v of nextSet) {
        if (!ordered.includes(v)) ordered.push(v);
      }
      onChange(ordered);
    }
  }

  const displayLabel = (() => {
    if (selectedValues.length === 0) return placeholder;
    if (allOptionsSelected && showAllOption) return allLabel;
    const labels = selectedValues.map(
      (v) => options.find((o) => o.value === v)?.label ?? v,
    );
    if (labels.length <= 2) return labels.join(", ");
    return `${labels.slice(0, 2).join(", ")} +${labels.length - 2} more`;
  })();

  return (
    <div ref={wrapperRef} className="relative flex w-full items-center">
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        className={`inline-flex w-full items-center justify-between text-left h-10 pl-3 pr-8 rounded-control bg-surface-card border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-state-change ${
          selectedValues.length === 0 ? "text-on-surface-muted" : "text-on-surface"
        } ${className}`}
      >
        <span className="block truncate">{displayLabel}</span>
      </button>

      <svg
        className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-muted transition-transform duration-state-change ${
          open ? "rotate-180" : ""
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

      {open && options.length > 0 && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={listboxRef}
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={ariaLabel}
              style={menuStyle ?? { position: "fixed", visibility: "hidden" }}
              className={`z-[100] flex flex-col rounded-card border border-border bg-surface-card shadow-lg ${
                searchable || (filterOptions && filterOptions.length > 0)
                  ? "w-[340px] max-w-[calc(100vw-16px)]"
                  : "w-max max-w-[320px]"
              }`}
            >
              {searchable || (filterOptions && filterOptions.length > 0) ? (
                <div className="shrink-0 rounded-t-card border-b border-border bg-surface/50 px-2.5 py-2 flex items-center gap-2">
                  {searchable ? (
                    <div className="relative flex-1 min-w-0">
                      <svg
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-on-surface-muted"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.3-4.3" />
                      </svg>
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        className="h-8 w-full rounded-control border border-border bg-surface-card pl-8 pr-2.5 text-xs text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                      />
                    </div>
                  ) : null}

                  {filterOptions && filterOptions.length > 0 ? (
                    <div ref={filterMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={filterMenuOpen}
                        aria-label="Filter by status"
                        onClick={() => setFilterMenuOpen((prev) => !prev)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface-card pl-2.5 pr-2 text-xs font-medium text-on-surface hover:border-primary/40 hover:bg-surface-muted/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 transition-colors cursor-pointer"
                      >
                        <span className="truncate max-w-[110px]">
                          {activeFilter === "all"
                            ? `All (${options.length})`
                            : (filterOptions.find((f) => f.value === activeFilter)?.label ??
                              activeFilter)}
                        </span>
                        <svg
                          className={`h-3.5 w-3.5 shrink-0 text-on-surface-muted transition-transform duration-150 ${
                            filterMenuOpen ? "rotate-180" : ""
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
                      </button>

                      {filterMenuOpen ? (
                        <div
                          role="menu"
                          className="absolute right-0 top-full mt-1 z-[110] min-w-[150px] rounded-card border border-border bg-surface-card py-1 shadow-xl"
                        >
                          {[
                            { value: "all", label: `All (${options.length})` },
                            ...filterOptions,
                          ].map((f) => {
                            const isCurrent = activeFilter === f.value;
                            return (
                              <button
                                key={f.value}
                                type="button"
                                role="menuitemradio"
                                aria-checked={isCurrent}
                                onClick={() => {
                                  setActiveFilter(f.value);
                                  setFilterMenuOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                  isCurrent
                                    ? "bg-primary-container text-primary font-medium"
                                    : "text-on-surface hover:bg-surface-muted"
                                }`}
                              >
                                <span className="truncate">{f.label}</span>
                                {isCurrent ? (
                                  <svg
                                    className="h-3.5 w-3.5 shrink-0 text-primary"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex-1 overflow-y-auto rounded-b-card py-1 [scrollbar-width:thin]">
                {showAllOption && filteredOptions.length > 0 ? (
                  <>
                    <button
                      type="button"
                      role="option"
                      aria-selected={allSelected}
                      onClick={toggleAll}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left font-label text-label-md transition-colors duration-state-change ${
                        allSelected
                          ? "bg-primary-container text-primary"
                          : "text-on-surface hover:bg-surface-muted"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                            allSelected
                              ? "border-primary bg-primary text-on-primary"
                              : "border-border bg-surface-card"
                          }`}
                        >
                          {allSelected ? (
                            <svg
                              className="h-3 w-3"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          ) : null}
                        </span>
                        <span className="truncate">
                          {activeFilter !== "all" || searchQuery.trim()
                            ? `Select all shown (${filteredOptions.length})`
                            : allLabel}
                        </span>
                      </span>
                    </button>
                    <div className="my-1 border-t border-border" />
                  </>
                ) : null}

                {filteredOptions.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-on-surface-muted">
                    No matching options
                  </p>
                ) : (
                  filteredOptions.map((opt) => {
                    const isSelected = selectedSet.has(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => toggleOption(opt.value)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left font-body text-body-md transition-colors duration-state-change ${
                          isSelected
                            ? "bg-primary-container text-primary font-medium"
                            : "text-on-surface hover:bg-surface-muted"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0 truncate">
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              isSelected
                                ? "border-primary bg-primary text-on-primary"
                                : "border-border bg-surface-card"
                            }`}
                          >
                            {isSelected ? (
                              <svg
                                className="h-3 w-3"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            ) : null}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {opt.badge ? (
                          <span
                            className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              opt.badgeClassName ?? "bg-surface-muted text-on-surface-muted"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
