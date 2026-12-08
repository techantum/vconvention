"use client";

import { useState, type SelectHTMLAttributes } from "react";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  wrapperClassName?: string;
  iconClassName?: string;
};

export function Select({
  className = "",
  wrapperClassName = "relative inline-flex items-center",
  iconClassName = "w-4 h-4 right-2.5",
  children,
  onMouseDown,
  onKeyDown,
  onChange,
  onBlur,
  style,
  ...props
}: SelectProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={wrapperClassName}>
      <select
        aria-expanded={open}
        onMouseDown={(e) => {
          setOpen((prev) => !prev);
          onMouseDown?.(e);
        }}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
            setOpen(true);
          } else if (e.key === "Escape" || e.key === "Tab") {
            setOpen(false);
          }
          onKeyDown?.(e);
        }}
        onChange={(e) => {
          setOpen(false);
          onChange?.(e);
        }}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
        style={{ backgroundImage: "none", ...style }}
        className={`appearance-none h-10 pl-3 pr-8 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
        {...props}
      >
        {children}
      </select>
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
    </div>
  );
}
