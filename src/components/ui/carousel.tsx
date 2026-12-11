"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

export type CarouselBreakpoint = "mobile" | "tablet" | "laptop" | "xl";
export type CarouselSlidesValue = number | "auto";
export type ResponsiveSlidesPerView = Partial<
  Record<CarouselBreakpoint, CarouselSlidesValue>
>;
export type CarouselGap = "xs" | "sm" | "md" | "lg" | "xl";

const GAP_PX_MAP: Record<CarouselGap, number> = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export function resolveCarouselGapPx(gap: CarouselGap | number = "md"): number {
  if (typeof gap === "number") {
    return Number.isFinite(gap) && gap >= 0 ? gap : GAP_PX_MAP.md;
  }
  return GAP_PX_MAP[gap] ?? GAP_PX_MAP.md;
}

export function resolveSlideBasis(
  value: CarouselSlidesValue | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  if (value === "auto") return "auto";
  const count = Math.max(1, Number(value));
  if (!Number.isFinite(count)) return "auto";
  if (count === 1) return "100%";
  return `calc((100% - (${count} - 1) * var(--vc-gap)) / ${count})`;
}

export function buildCarouselCssVars(
  slidesPerView: CarouselSlidesValue | ResponsiveSlidesPerView = "auto",
  gap: CarouselGap | number = "md",
): Record<string, string> {
  const vars: Record<string, string> = {
    "--vc-carousel-gap": `${resolveCarouselGapPx(gap)}px`,
  };

  if (typeof slidesPerView === "number" || slidesPerView === "auto") {
    const basis = resolveSlideBasis(slidesPerView);
    if (basis) vars["--vc-basis-mobile"] = basis;
    return vars;
  }

  const mobile = resolveSlideBasis(slidesPerView.mobile);
  const tablet = resolveSlideBasis(slidesPerView.tablet);
  const laptop = resolveSlideBasis(slidesPerView.laptop);
  const xl = resolveSlideBasis(slidesPerView.xl);

  if (mobile) vars["--vc-basis-mobile"] = mobile;
  if (tablet) vars["--vc-basis-tablet"] = tablet;
  if (laptop) vars["--vc-basis-laptop"] = laptop;
  if (xl) vars["--vc-basis-xl"] = xl;

  return vars;
}

export type CarouselScrollMetrics = {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
};

export type CarouselScrollState = {
  canScrollPrev: boolean;
  canScrollNext: boolean;
  hasOverflow: boolean;
  pageCount: number;
  activePage: number;
};

const SCROLL_EPSILON = 2;

export function computeCarouselScrollState({
  scrollLeft,
  scrollWidth,
  clientWidth,
}: CarouselScrollMetrics): CarouselScrollState {
  if (clientWidth <= 0 || scrollWidth <= clientWidth + SCROLL_EPSILON) {
    return {
      canScrollPrev: false,
      canScrollNext: false,
      hasOverflow: false,
      pageCount: 1,
      activePage: 0,
    };
  }

  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  const clampedLeft = Math.min(Math.max(0, scrollLeft), maxScroll);
  const canScrollPrev = clampedLeft > SCROLL_EPSILON;
  const canScrollNext = clampedLeft < maxScroll - SCROLL_EPSILON;
  const pageCount = Math.max(1, Math.ceil(scrollWidth / clientWidth));
  const progress = maxScroll > 0 ? clampedLeft / maxScroll : 0;
  const activePage = Math.min(
    pageCount - 1,
    Math.max(0, Math.round(progress * (pageCount - 1))),
  );

  return {
    canScrollPrev,
    canScrollNext,
    hasOverflow: true,
    pageCount,
    activePage,
  };
}

export type CarouselProps = {
  children: ReactNode;
  /**
   * Number of visible slides per breakpoint (`mobile` <768px, `tablet` >=768px,
   * `laptop` >=1024px, `xl` >=1280px), or `"auto"` for natural-width items such
   * as tabs, chips, and filter controls.
   */
  slidesPerView?: CarouselSlidesValue | ResponsiveSlidesPerView;
  /** Spacing between items. Maps to design-system gutter tokens or a pixel number. */
  gap?: CarouselGap | number;
  /** CSS scroll-snap behavior on the horizontal track. */
  snap?: "mandatory" | "proximity" | "none";
  /**
   * Show previous/next chevron buttons.
   * `"auto"` displays them only when items overflow horizontally.
   */
  showArrows?: boolean | "auto";
  /**
   * `"overlay"` floats compact arrows over the left/right edges (with optional fade).
   * `"inline"` places arrows beside the track so they never overlap item content.
   */
  arrowVariant?: "overlay" | "inline";
  /** Show pagination dots below the track when content overflows. */
  showDots?: boolean;
  /** Render subtle edge fade gradients when more items exist off-screen. */
  showFade?: boolean;
  /** Tailwind gradient origin class matching the surrounding surface (e.g. `from-surface`, `from-surface-card`). */
  fadeFromClass?: string;
  /** Wrap around from the end back to the start (and vice versa). */
  loop?: boolean;
  /** Optional auto-advance interval in milliseconds (pauses on hover/focus and respects reduced motion). */
  autoPlayMs?: number;
  /** Allow desktop pointer drag-to-scroll without blocking clicks on interactive controls. */
  draggable?: boolean;
  /** Fraction of the viewport width to advance per arrow click (default `0.8`). */
  scrollStepRatio?: number;
  /** Semantic wrapper element. */
  as?: "div" | "nav" | "section";
  /** Optional ARIA role applied directly to the scrollable track (e.g. `"tablist"`). */
  trackRole?: string;
  /** Accessible label for the carousel container (and track when `trackRole` is set). */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  className?: string;
  trackClassName?: string;
};

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, label, [role="button"], [role="combobox"], [role="tab"], [contenteditable="true"]',
    ),
  );
}

export function Carousel({
  children,
  slidesPerView = "auto",
  gap = "md",
  snap,
  showArrows = "auto",
  arrowVariant = "overlay",
  showDots = false,
  showFade = true,
  fadeFromClass = "from-surface",
  loop = false,
  autoPlayMs,
  draggable = true,
  scrollStepRatio = 0.8,
  as: Component = "div",
  trackRole,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className = "",
  trackClassName = "",
}: CarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [scrollState, setScrollState] = useState<CarouselScrollState>({
    canScrollPrev: false,
    canScrollNext: false,
    hasOverflow: false,
    pageCount: 1,
    activePage: 0,
  });

  const hasNumericSlides = useMemo(() => {
    if (typeof slidesPerView === "number") return true;
    if (slidesPerView === "auto") return false;
    return Object.values(slidesPerView).some((val) => typeof val === "number");
  }, [slidesPerView]);

  const effectiveSnap = snap ?? (hasNumericSlides ? "mandatory" : "proximity");

  const trackStyle = useMemo(
    () => buildCarouselCssVars(slidesPerView, gap) as CSSProperties,
    [slidesPerView, gap],
  );

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const next = computeCarouselScrollState({
      scrollLeft: el.scrollLeft,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    });
    setScrollState((prev) => {
      if (
        prev.canScrollPrev === next.canScrollPrev &&
        prev.canScrollNext === next.canScrollNext &&
        prev.hasOverflow === next.hasOverflow &&
        prev.pageCount === next.pageCount &&
        prev.activePage === next.activePage
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    syncScrollState();

    const handleScroll = () => syncScrollState();
    el.addEventListener("scroll", handleScroll, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => syncScrollState());
      resizeObserver.observe(el);
      Array.from(el.children).forEach((child) => resizeObserver?.observe(child));
    }

    window.addEventListener("resize", handleScroll);
    return () => {
      el.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      resizeObserver?.disconnect();
    };
  }, [syncScrollState, children]);

  const scrollByDirection = useCallback(
    (direction: -1 | 1) => {
      const el = trackRef.current;
      if (!el) return;

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= SCROLL_EPSILON) return;

      const step = Math.max(
        120,
        Math.round(el.clientWidth * (hasNumericSlides ? 1 : scrollStepRatio)),
      );

      if (direction === 1 && el.scrollLeft >= maxScroll - SCROLL_EPSILON) {
        if (loop) {
          el.scrollTo({ left: 0, behavior: "smooth" });
        }
        return;
      }

      if (direction === -1 && el.scrollLeft <= SCROLL_EPSILON) {
        if (loop) {
          el.scrollTo({ left: maxScroll, behavior: "smooth" });
        }
        return;
      }

      const target = Math.min(
        maxScroll,
        Math.max(0, el.scrollLeft + direction * step),
      );
      el.scrollTo({ left: target, behavior: "smooth" });
    },
    [hasNumericSlides, loop, scrollStepRatio],
  );

  const scrollToPage = useCallback((pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const pageCount = Math.max(1, Math.ceil(el.scrollWidth / el.clientWidth));
    const ratio = pageCount > 1 ? pageIndex / (pageCount - 1) : 0;
    el.scrollTo({ left: Math.round(maxScroll * ratio), behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (!autoPlayMs || autoPlayMs <= 0 || isPaused || !scrollState.hasOverflow) {
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const el = trackRef.current;
      if (!el) return;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (el.scrollLeft >= maxScroll - SCROLL_EPSILON) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        scrollByDirection(1);
      }
    }, autoPlayMs);

    return () => window.clearInterval(timer);
  }, [autoPlayMs, isPaused, scrollByDirection, scrollState.hasOverflow]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.getAttribute("role") === "combobox")
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        if (scrollState.canScrollPrev || loop) {
          event.preventDefault();
          scrollByDirection(-1);
        }
      } else if (event.key === "ArrowRight") {
        if (scrollState.canScrollNext || loop) {
          event.preventDefault();
          scrollByDirection(1);
        }
      }
    },
    [loop, scrollByDirection, scrollState.canScrollNext, scrollState.canScrollPrev],
  );

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (!draggable || event.pointerType !== "mouse" || event.button !== 0) {
        return;
      }
      if (isInteractiveElement(event.target)) return;
      const el = trackRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + SCROLL_EPSILON) return;

      dragStateRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startScrollLeft: el.scrollLeft,
        moved: false,
      };
    },
    [draggable],
  );

  const handlePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active) return;
    const el = trackRef.current;
    if (!el) return;

    const deltaX = event.clientX - state.startX;
    if (!state.moved && Math.abs(deltaX) > 6) {
      state.moved = true;
      setIsDragging(true);
      el.setPointerCapture?.(state.pointerId);
    }
    if (state.moved) {
      el.scrollLeft = state.startScrollLeft - deltaX;
    }
  }, []);

  const endPointerDrag = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active) return;
    const el = trackRef.current;
    if (state.moved) {
      el?.releasePointerCapture?.(event.pointerId);
    }
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    setIsDragging(false);
  }, []);

  const shouldRenderArrows =
    showArrows === true || (showArrows === "auto" && scrollState.hasOverflow);
  const prevEnabled = loop ? scrollState.hasOverflow : scrollState.canScrollPrev;
  const nextEnabled = loop ? scrollState.hasOverflow : scrollState.canScrollNext;

  const snapClass =
    effectiveSnap === "mandatory"
      ? "snap-x snap-mandatory"
      : effectiveSnap === "proximity"
        ? "snap-x snap-proximity"
        : "";

  const arrowButtonBase =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-card/95 text-on-surface shadow-sm backdrop-blur-xs transition-all duration-state-change hover:border-primary/40 hover:bg-surface-card hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 cursor-pointer disabled:pointer-events-none disabled:opacity-0";

  const prevButton = (
    <button
      type="button"
      aria-label="Scroll left"
      disabled={!prevEnabled}
      onClick={() => scrollByDirection(-1)}
      className={
        arrowVariant === "overlay"
          ? `${arrowButtonBase} absolute left-1 top-1/2 z-20 -translate-y-1/2`
          : `${arrowButtonBase} disabled:opacity-35 disabled:pointer-events-auto disabled:cursor-not-allowed`
      }
    >
      <svg
        className="h-4 w-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
    </button>
  );

  const nextButton = (
    <button
      type="button"
      aria-label="Scroll right"
      disabled={!nextEnabled}
      onClick={() => scrollByDirection(1)}
      className={
        arrowVariant === "overlay"
          ? `${arrowButtonBase} absolute right-1 top-1/2 z-20 -translate-y-1/2`
          : `${arrowButtonBase} disabled:opacity-35 disabled:pointer-events-auto disabled:cursor-not-allowed`
      }
    >
      <svg
        className="h-4 w-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
  );

  const track = (
    <div className="relative min-w-0 flex-1">
      {showFade && scrollState.canScrollPrev ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r ${fadeFromClass} to-transparent`}
        />
      ) : null}

      <div
        ref={trackRef}
        role={trackRole}
        aria-label={trackRole ? ariaLabel : undefined}
        aria-labelledby={trackRole ? ariaLabelledBy : undefined}
        style={trackStyle}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointerDrag}
        onPointerCancel={endPointerDrag}
        className={`vc-carousel-track vc-scrollbar-none flex flex-nowrap items-center overflow-x-auto scroll-smooth ${snapClass} ${
          isDragging ? "cursor-grabbing select-none scroll-auto" : ""
        } ${trackClassName}`.trim()}
      >
        {children}
      </div>

      {showFade && scrollState.canScrollNext ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l ${fadeFromClass} to-transparent`}
        />
      ) : null}

      {shouldRenderArrows && arrowVariant === "overlay" ? (
        <>
          {prevButton}
          {nextButton}
        </>
      ) : null}
    </div>
  );

  return (
    <Component
      aria-label={trackRole ? undefined : ariaLabel}
      aria-labelledby={trackRole ? undefined : ariaLabelledBy}
      aria-roledescription={trackRole ? undefined : "carousel"}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      className={`relative min-w-0 max-w-full ${className}`.trim()}
    >
      {shouldRenderArrows && arrowVariant === "inline" ? (
        <div className="flex min-w-0 items-center gap-gutter-sm">
          {prevButton}
          {track}
          {nextButton}
        </div>
      ) : (
        track
      )}

      {showDots && scrollState.hasOverflow && scrollState.pageCount > 1 ? (
        <div
          role="tablist"
          aria-label="Carousel pagination"
          className="mt-gutter-md flex items-center justify-center gap-1.5"
        >
          {Array.from({ length: scrollState.pageCount }, (_, idx) => {
            const active = idx === scrollState.activePage;
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Go to slide group ${idx + 1} of ${scrollState.pageCount}`}
                onClick={() => scrollToPage(idx)}
                className={`h-2 rounded-full transition-all duration-state-change cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 ${
                  active
                    ? "w-5 bg-primary"
                    : "w-2 bg-border hover:bg-on-surface-muted/50"
                }`}
              />
            );
          })}
        </div>
      ) : null}
    </Component>
  );
}

export type CarouselItemProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  className?: string;
};

export function CarouselItem({
  children,
  className = "",
  ...rest
}: CarouselItemProps) {
  return (
    <div
      className={`vc-carousel-item shrink-0 snap-start min-w-0 ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
