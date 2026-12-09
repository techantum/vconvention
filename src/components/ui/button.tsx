"use client";

import Link, { type LinkProps } from "next/link";
import {
  useCallback,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

type SharedProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  sheen?: boolean;
  ripple?: boolean;
  className?: string;
  children?: ReactNode;
};

export type ButtonProps = SharedProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

export type LinkButtonProps = SharedProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> &
  LinkProps & {
    href: LinkProps["href"];
  };

type RippleItem = {
  id: number;
  x: number;
  y: number;
  size: number;
};

const BASE_CLASSES =
  "group relative isolate overflow-hidden inline-flex items-center justify-center rounded-control whitespace-nowrap shrink-0 select-none cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:hover:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-1 active:translate-y-0 active:scale-[0.96] disabled:opacity-60 disabled:cursor-not-allowed disabled:pointer-events-none [&_svg]:transition-transform [&_svg]:duration-300 [&_svg]:ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:[&_svg]:scale-110";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(15,23,42,0.08)] hover:bg-primary-hover hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_22px_-6px_color-mix(in_srgb,var(--color-primary)_55%,transparent)] active:shadow-sm",
  secondary:
    "border border-border bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:-translate-y-0.5 hover:border-[var(--color-hover)] hover:bg-[color-mix(in_srgb,var(--color-hover)_10%,var(--color-surface-card))] hover:text-[var(--color-hover)] hover:shadow-sm active:shadow-none",
  ghost:
    "bg-transparent text-on-surface-muted hover:bg-surface-muted hover:text-on-surface",
  danger:
    "bg-error text-on-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(15,23,42,0.08)] hover:opacity-95 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-6px_color-mix(in_srgb,var(--color-error)_55%,transparent)] active:shadow-sm",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-gutter-md gap-gutter-xs font-supporting text-supporting-sm",
  md: "h-10 px-gutter-lg gap-gutter-sm font-label text-label-md",
  lg: "h-11 px-gutter-xl gap-gutter-sm font-label text-label-md",
};

const RIPPLE_TONE: Record<ButtonVariant, string> = {
  primary: "bg-white/40",
  danger: "bg-white/40",
  secondary: "bg-[color-mix(in_srgb,var(--color-primary)_22%,transparent)]",
  ghost: "bg-[color-mix(in_srgb,var(--color-primary)_16%,transparent)]",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return `${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim();
}

function SheenOverlay() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-0 overflow-hidden rounded-[inherit]"
    >
      <span className="absolute -inset-y-2 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[320%] motion-reduce:hidden" />
    </span>
  );
}

export function Button(props: ButtonProps | LinkButtonProps) {
  const {
    variant = "primary",
    size = "md",
    sheen = variant === "primary" || variant === "danger",
    ripple = true,
    className = "",
    children,
    ...rest
  } = props;

  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const nextRippleId = useRef(0);

  const spawnRipple = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      if (!ripple) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const diameter = Math.max(rect.width, rect.height) * 2.2;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const id = ++nextRippleId.current;
      setRipples((prev) => [...prev.slice(-3), { id, x, y, size: diameter }]);
    },
    [ripple],
  );

  const removeRipple = useCallback((id: number) => {
    setRipples((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const classes = buttonClasses({ variant, size, className });

  const overlays = (
    <>
      {sheen ? <SheenOverlay /> : null}
      {ripples.map((item) => (
        <span
          key={item.id}
          aria-hidden="true"
          onAnimationEnd={() => removeRipple(item.id)}
          style={{
            left: item.x,
            top: item.y,
            width: item.size,
            height: item.size,
          }}
          className={`vc-btn-ripple pointer-events-none absolute rounded-full ${RIPPLE_TONE[variant]}`}
        />
      ))}
    </>
  );

  if ("href" in props && props.href !== undefined) {
    const {
      href,
      prefetch = false,
      onClick,
      ...linkRest
    } = rest as Omit<LinkButtonProps, keyof SharedProps>;
    return (
      <Link
        href={href}
        prefetch={prefetch}
        className={classes}
        onClick={(e) => {
          spawnRipple(e);
          onClick?.(e);
        }}
        {...linkRest}
      >
        {overlays}
        {children}
      </Link>
    );
  }

  const {
    type = "button",
    onClick,
    ...buttonRest
  } = rest as Omit<ButtonProps, keyof SharedProps>;

  return (
    <button
      type={type}
      className={classes}
      onClick={(e) => {
        spawnRipple(e);
        onClick?.(e);
      }}
      {...buttonRest}
    >
      {overlays}
      {children}
    </button>
  );
}
