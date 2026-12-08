"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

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
  const wrapperRef = useRef<HTMLDivElement>(null);

  const currentValue = isControlled ? String(value ?? "") : uncontrolledValue;
  const selectedOption =
    options.find((opt) => opt.value === currentValue) ?? options[0] ?? null;

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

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
          if (onBlur && !wrapperRef.current?.contains(e.relatedTarget as Node)) {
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

      {open && options.length > 0 ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 top-full z-50 mt-1.5 min-w-full w-max max-w-[280px] max-h-64 overflow-y-auto rounded-card border border-border bg-surface-card py-1 shadow-lg"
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
        </div>
      ) : null}
    </div>
  );
}
