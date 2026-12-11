import { describe, expect, it } from "vitest";
import {
  buildCarouselCssVars,
  computeCarouselScrollState,
  resolveCarouselGapPx,
  resolveSlideBasis,
} from "./carousel";

describe("carousel utilities", () => {
  it("resolves named gutter gaps and numeric gaps", () => {
    expect(resolveCarouselGapPx("xs")).toBe(4);
    expect(resolveCarouselGapPx("sm")).toBe(8);
    expect(resolveCarouselGapPx("md")).toBe(12);
    expect(resolveCarouselGapPx("lg")).toBe(16);
    expect(resolveCarouselGapPx("xl")).toBe(24);
    expect(resolveCarouselGapPx(20)).toBe(20);
    expect(resolveCarouselGapPx(-5)).toBe(12);
  });

  it("computes slide basis for auto, single, and multi-column layouts", () => {
    expect(resolveSlideBasis("auto")).toBe("auto");
    expect(resolveSlideBasis(1)).toBe("100%");
    expect(resolveSlideBasis(3)).toBe(
      "calc((100% - (3 - 1) * var(--vc-gap)) / 3)",
    );
  });

  it("builds responsive CSS variables for mobile, tablet, laptop, and xl breakpoints", () => {
    const vars = buildCarouselCssVars(
      { mobile: 1, tablet: 2, laptop: 3, xl: 4 },
      "lg",
    );

    expect(vars).toEqual({
      "--vc-carousel-gap": "16px",
      "--vc-basis-mobile": "100%",
      "--vc-basis-tablet": "calc((100% - (2 - 1) * var(--vc-gap)) / 2)",
      "--vc-basis-laptop": "calc((100% - (3 - 1) * var(--vc-gap)) / 3)",
      "--vc-basis-xl": "calc((100% - (4 - 1) * var(--vc-gap)) / 4)",
    });
  });

  it("supports mixed auto and numeric breakpoint values", () => {
    const vars = buildCarouselCssVars(
      { mobile: "auto", tablet: "auto", laptop: 3, xl: 4 },
      "sm",
    );

    expect(vars["--vc-basis-mobile"]).toBe("auto");
    expect(vars["--vc-basis-tablet"]).toBe("auto");
    expect(vars["--vc-basis-laptop"]).toBe(
      "calc((100% - (3 - 1) * var(--vc-gap)) / 3)",
    );
    expect(vars["--vc-basis-xl"]).toBe(
      "calc((100% - (4 - 1) * var(--vc-gap)) / 4)",
    );
  });

  it("computes overflow and pagination state accurately", () => {
    expect(
      computeCarouselScrollState({
        scrollLeft: 0,
        scrollWidth: 320,
        clientWidth: 320,
      }),
    ).toEqual({
      canScrollPrev: false,
      canScrollNext: false,
      hasOverflow: false,
      pageCount: 1,
      activePage: 0,
    });

    expect(
      computeCarouselScrollState({
        scrollLeft: 0,
        scrollWidth: 960,
        clientWidth: 320,
      }),
    ).toEqual({
      canScrollPrev: false,
      canScrollNext: true,
      hasOverflow: true,
      pageCount: 3,
      activePage: 0,
    });

    expect(
      computeCarouselScrollState({
        scrollLeft: 320,
        scrollWidth: 960,
        clientWidth: 320,
      }),
    ).toEqual({
      canScrollPrev: true,
      canScrollNext: true,
      hasOverflow: true,
      pageCount: 3,
      activePage: 1,
    });

    expect(
      computeCarouselScrollState({
        scrollLeft: 640,
        scrollWidth: 960,
        clientWidth: 320,
      }),
    ).toEqual({
      canScrollPrev: true,
      canScrollNext: false,
      hasOverflow: true,
      pageCount: 3,
      activePage: 2,
    });
  });
});
