"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

export type SmartSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SmartSelectProps = {
  id?: string;
  ariaLabel?: string;
  value: string;
  options: readonly SmartSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
  wrapperClassName?: string;
  buttonClassName?: string;
};

export function SmartSelect({
  id,
  ariaLabel,
  value,
  options,
  placeholder = "Select option",
  disabled = false,
  hasError = false,
  onChange,
  onBlur,
  wrapperClassName = "relative w-full",
  buttonClassName,
}: SmartSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const updatePlacement = useCallback(() => {
    const el = buttonRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 38 + 12, 240);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < estimatedHeight && spaceAbove > spaceBelow);
  }, [options.length]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
        onBlur?.();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handleReposition = () => updatePlacement();

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [onBlur, open, updatePlacement]);

  function handleToggle() {
    if (disabled) return;
    if (!open) {
      updatePlacement();
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        updatePlacement();
        setOpen(true);
        return;
      }
      if (options.length === 0) return;
      const enabledOptions = options.filter((o) => !o.disabled);
      if (enabledOptions.length === 0) return;
      const currentIdx = enabledOptions.findIndex((o) => o.value === value);
      if (event.key === "ArrowDown") {
        const next = enabledOptions[(currentIdx + 1) % enabledOptions.length];
        if (next) onChange(next.value);
      } else if (event.key === "ArrowUp") {
        const prev =
          enabledOptions[(currentIdx - 1 + enabledOptions.length) % enabledOptions.length];
        if (prev) onChange(prev.value);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Tab" && open) {
      setOpen(false);
      onBlur?.();
    }
  }

  const borderClasses = hasError
    ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
    : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20";

  const triggerClasses =
    buttonClassName ??
    `w-full h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border font-body text-body-md text-left flex items-center justify-between focus:outline-none ${
      disabled ? "opacity-60 cursor-not-allowed bg-surface-muted" : "cursor-pointer"
    } ${borderClasses}`;

  return (
    <div ref={containerRef} className={wrapperClassName}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        data-invalid={hasError || undefined}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!open) onBlur?.();
        }}
        className={triggerClasses}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <svg
          className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${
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
      </button>

      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute left-0 right-0 min-w-full z-40 max-h-60 overflow-y-auto rounded-control border border-border bg-surface-card py-1 shadow-lg ${
            openUpward ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          {options.length === 0 ? (
            <li className="px-gutter-md py-2 font-supporting text-supporting-sm text-on-surface-muted">
              No options available
            </li>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`px-gutter-md py-2 font-body text-body-md flex items-center justify-between gap-2 ${
                    opt.disabled
                      ? "text-on-surface-muted opacity-50 cursor-not-allowed"
                      : isSelected
                        ? "bg-primary-container text-primary font-medium cursor-pointer"
                        : "text-on-surface hover:bg-surface-muted cursor-pointer"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected ? (
                    <svg
                      className="w-4 h-4 shrink-0 text-primary"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
