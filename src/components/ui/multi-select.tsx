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
  disabled = false,
  className = "",
}: MultiSelectProps) {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  const selectedSet = new Set(selectedValues);
  const allSelected =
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
    if (allSelected) {
      onChange([]);
    } else {
      onChange(options.map((opt) => opt.value));
    }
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
    if (allSelected && showAllOption) return allLabel;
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
              className="z-[100] w-max max-w-[320px] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden rounded-card border border-border bg-surface-card py-1 shadow-lg"
            >
              {showAllOption ? (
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
                      <span className="truncate">{allLabel}</span>
                    </span>
                  </button>
                  <div className="my-1 border-t border-border" />
                </>
              ) : null}

              {options.map((opt) => {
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
                    <span className="flex items-center gap-2.5 truncate">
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
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
