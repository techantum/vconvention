"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  wrapperClassName?: string;
  iconClassName?: string;
};

type ParsedOption = {
  value: string;
  label: string;
  disabled: boolean;
};

function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

function parseOptions(children: ReactNode): ParsedOption[] {
  const result: ParsedOption[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>(child)) {
      return;
    }
    if (child.type === "option") {
      const label = extractText(child.props.children).trim();
      const rawValue = child.props.value !== undefined ? String(child.props.value) : label;
      result.push({
        value: rawValue,
        label,
        disabled: Boolean(child.props.disabled),
      });
    } else if (child.props.children) {
      result.push(...parseOptions(child.props.children));
    }
  });

  return result;
}

export function Select({
  className = "",
  wrapperClassName = "relative inline-flex items-center",
  iconClassName = "w-4 h-4 right-2.5",
  children,
  value,
  defaultValue,
  onChange,
  onBlur,
  disabled,
  id,
  name,
  style,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SelectProps) {
  const listboxId = useId();
  const options = useMemo(() => parseOptions(children), [children]);
  const isControlled = value !== undefined;

  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() => {
    if (defaultValue !== undefined) return String(defaultValue);
    return options[0]?.value ?? "";
  });
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  const currentValue = isControlled ? String(value ?? "") : uncontrolledValue;
  const selectedOption =
    options.find((opt) => opt.value === currentValue) ?? options[0] ?? null;

  const updateMenuPosition = useCallback(() => {
    const triggerEl = wrapperRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const gap = 6;
    const viewportPadding = 8;
    const maxMenuHeight = 256;
    const measuredHeight =
      listboxRef.current?.offsetHeight ?? Math.min(maxMenuHeight, options.length * 40 + 10);
    const measuredWidth = listboxRef.current?.offsetWidth ?? rect.width;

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
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    const parentDialog = wrapperRef.current?.closest("dialog[open]") as HTMLElement | null;
    setPortalTarget(parentDialog ?? document.body);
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

  function commitSelection(option: ParsedOption) {
    if (option.disabled) return;
    if (!isControlled) {
      setUncontrolledValue(option.value);
    }
    setOpen(false);

    if (onChange) {
      const syntheticTarget = {
        value: option.value,
        name: name ?? "",
        id: id ?? "",
      };
      const syntheticEvent = {
        target: syntheticTarget,
        currentTarget: syntheticTarget,
      } as unknown as ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open && highlightedIndex >= 0 && options[highlightedIndex]) {
        commitSelection(options[highlightedIndex]);
      } else {
        const idx = options.findIndex((o) => o.value === currentValue);
        setHighlightedIndex(idx >= 0 ? idx : 0);
        setOpen((prev) => !prev);
      }
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        const idx = options.findIndex((o) => o.value === currentValue);
        setHighlightedIndex(idx >= 0 ? idx : 0);
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => {
          for (let i = 1; i <= options.length; i += 1) {
            const next = (prev + i) % options.length;
            if (!options[next]?.disabled) return next;
          }
          return prev;
        });
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        const idx = options.findIndex((o) => o.value === currentValue);
        setHighlightedIndex(idx >= 0 ? idx : Math.max(0, options.length - 1));
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => {
          for (let i = 1; i <= options.length; i += 1) {
            const next = (prev - i + options.length) % options.length;
            if (!options[next]?.disabled) return next;
          }
          return prev;
        });
      }
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapperRef} className={wrapperClassName}>
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}

      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        style={style}
        onClick={() => {
          if (disabled) return;
          const idx = options.findIndex((o) => o.value === currentValue);
          setHighlightedIndex(idx >= 0 ? idx : 0);
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        onBlur={(e) => {
          const related = e.relatedTarget as Node | null;
          const insideWrapper = related ? (wrapperRef.current?.contains(related) ?? false) : false;
          const insideListbox = related ? (listboxRef.current?.contains(related) ?? false) : false;
          if (onBlur && !insideWrapper && !insideListbox) {
            onBlur(e as unknown as React.FocusEvent<HTMLSelectElement>);
          }
        }}
        className={`inline-flex items-center justify-between text-left h-10 pl-3 pr-8 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-state-change ${className}`}
      >
        <span className="block truncate">{selectedOption?.label ?? ""}</span>
      </button>

      <svg
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-on-surface-muted transition-transform duration-state-change ${iconClassName} ${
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

      {open && options.length > 0 && portalTarget
        ? createPortal(
            <div
              ref={listboxRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={menuStyle ?? { position: "fixed", visibility: "hidden" }}
              className="z-[100] w-max max-w-[280px] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden rounded-card border border-border bg-surface-card py-1 shadow-lg"
            >
              {options.map((opt, idx) => {
                const isSelected = opt.value === currentValue;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => commitSelection(opt)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left font-body text-body-md transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-50 ${
                      isSelected
                        ? "bg-primary-container text-primary font-medium"
                        : isHighlighted
                          ? "bg-surface-muted text-on-surface"
                          : "text-on-surface hover:bg-surface-muted"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected ? (
                      <svg
                        className="h-4 w-4 shrink-0 text-primary"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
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
            </div>,
            portalTarget,
          )
        : null}
    </div>
  );
}
