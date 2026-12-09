export type BrandingTheme = {
  companyName: string;
  logoUrl: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  faviconUrl?: string | null;
  primaryButtonColor: string;
  primaryButtonTextColor: string;
  secondaryButtonColor: string;
  secondaryButtonTextColor: string;
  activeStatusColor: string;
  hoverColor: string;
  fontFamily: string;
  paragraphSize: string;
  h1Size: string;
  h2Size: string;
  h3Size: string;
  h4Size: string;
  h5Size: string;
  h6Size: string;
};

export const DEFAULT_BRANDING_THEME: BrandingTheme = {
  companyName: "VCONVENTION",
  logoUrl: null,
  faviconUrl: null,
  primaryButtonColor: "#4F46E5",
  primaryButtonTextColor: "#FFFFFF",
  secondaryButtonColor: "#FFFFFF",
  secondaryButtonTextColor: "#0F172A",
  activeStatusColor: "#10B981",
  hoverColor: "#4338CA",
  fontFamily: "Inter",
  paragraphSize: "14px",
  h1Size: "26px",
  h2Size: "22px",
  h3Size: "18px",
  h4Size: "16px",
  h5Size: "14px",
  h6Size: "12px",
};

export function brandingThemeCss(theme: BrandingTheme) {
  const family = theme.fontFamily.includes(" ")
    ? `"${theme.fontFamily}", sans-serif`
    : `${theme.fontFamily}, sans-serif`;

  return `:root {
  --color-primary: ${theme.primaryButtonColor};
  --color-primary-button: ${theme.primaryButtonColor};
  --color-primary-button-text: ${theme.primaryButtonTextColor};
  --color-secondary-button: ${theme.secondaryButtonColor};
  --color-secondary-button-text: ${theme.secondaryButtonTextColor};
  --color-active-status: ${theme.activeStatusColor};
  --color-hover: ${theme.hoverColor};
  --brand-font-family: ${family};
  --brand-paragraph-size: ${theme.paragraphSize};
  --brand-h1-size: ${theme.h1Size};
  --brand-h2-size: ${theme.h2Size};
  --brand-h3-size: ${theme.h3Size};
  --brand-h4-size: ${theme.h4Size};
  --brand-h5-size: ${theme.h5Size};
  --brand-h6-size: ${theme.h6Size};
}
body, button, input, select, textarea, h1, h2, h3, h4, h5, h6, p, a, span, label, th, td,
.font-body, .font-title, .font-section, .font-label, .font-supporting, .font-kpi {
  font-family: var(--brand-font-family) !important;
}
body, p, li, td, input, select, textarea, .text-body-md, .text-sm, [data-design-text-token="body-md"] {
  font-size: var(--brand-paragraph-size) !important;
}
h1, .text-page-title, .text-kpi-value, .text-2xl, .text-3xl,
[data-design-text-token="page-title"], [data-design-text-token="kpi-value"] {
  font-size: var(--brand-h1-size) !important;
}
h2, .text-section-heading, .text-xl, [data-design-text-token="section-heading"] {
  font-size: var(--brand-h2-size) !important;
}
h3, .text-lg {
  font-size: var(--brand-h3-size) !important;
}
h4, .text-card-title, .text-base, [data-design-text-token="card-title"] {
  font-size: var(--brand-h4-size) !important;
}
h5, label, th, button, .text-label-md, [data-design-text-token="label-md"] {
  font-size: var(--brand-h5-size) !important;
}
h6, small, .text-supporting-sm, .text-xs, [data-design-text-token="supporting-sm"] {
  font-size: var(--brand-h6-size) !important;
}

/* Primary button & accent */
.bg-primary { background-color: var(--color-primary-button) !important; }
.text-on-primary,
button.bg-primary,
a.bg-primary,
button.bg-primary svg,
a.bg-primary svg {
  color: var(--color-primary-button-text) !important;
}
.text-primary { color: var(--color-primary-button) !important; }
.hover\\:text-primary:hover { color: var(--color-hover) !important; }
.bg-primary-container { background-color: color-mix(in srgb, var(--color-primary-button) 12%, transparent) !important; }
.text-on-primary-container { color: var(--color-primary-button) !important; }
.border-primary, .focus\\:border-primary:focus { border-color: var(--color-primary-button) !important; }
.focus\\:ring-primary\\/20:focus,
.focus-visible\\:ring-primary\\/30:focus-visible,
.focus-visible\\:ring-primary\\/35:focus-visible {
  --tw-ring-color: color-mix(in srgb, var(--color-primary-button) 25%, transparent) !important;
}

/* Secondary buttons */
main button.bg-surface-card.border-border:not([data-dropdown-trigger]),
main a.bg-surface-card.border-border,
button[data-component-variant="secondary"],
a[data-component-variant="secondary"] {
  background-color: var(--color-secondary-button) !important;
  color: var(--color-secondary-button-text) !important;
}
main button.bg-surface-card.border-border:not([data-dropdown-trigger]) svg,
main button.bg-surface-card.border-border:not([data-dropdown-trigger]) i,
main a.bg-surface-card.border-border svg,
main a.bg-surface-card.border-border i,
button[data-component-variant="secondary"] svg,
button[data-component-variant="secondary"] i,
a[data-component-variant="secondary"] svg,
a[data-component-variant="secondary"] i {
  color: var(--color-secondary-button-text) !important;
}
main button.bg-surface-card.border-border:not([data-dropdown-trigger]):hover,
main a.bg-surface-card.border-border:hover,
button[data-component-variant="secondary"]:hover,
a[data-component-variant="secondary"]:hover {
  background-color: color-mix(in srgb, var(--color-hover) 14%, var(--color-secondary-button)) !important;
  border-color: var(--color-hover) !important;
}

/* Hover state (primary buttons & admin sidebar) */
.hover\\:bg-primary-hover:hover,
button.bg-primary:hover,
a.bg-primary:hover {
  background-color: var(--color-hover) !important;
}

/* Active status badges & indicators */
.bg-success { background-color: var(--color-active-status) !important; }
.text-success { color: var(--color-active-status) !important; }
.bg-success-container { background-color: color-mix(in srgb, var(--color-active-status) 14%, transparent) !important; }
.text-on-success-container { color: var(--color-active-status) !important; }

/* Admin sidebar active & hover states */
aside nav a.bg-primary-container,
aside nav a[aria-current="page"] {
  background-color: color-mix(in srgb, var(--color-active-status) 14%, transparent) !important;
  color: var(--color-active-status) !important;
}
aside nav a.bg-primary-container svg,
aside nav a.bg-primary-container i,
aside nav a[aria-current="page"] svg,
aside nav a[aria-current="page"] i,
aside nav .nav-group[data-open="true"] > button.nav-group-toggle svg.text-primary,
aside nav .nav-group[data-open="true"] > button.nav-group-toggle i.text-primary {
  color: var(--color-active-status) !important;
}
aside nav a:hover,
aside nav button.nav-group-toggle:hover,
aside nav a.bg-primary-container:hover,
aside nav a[aria-current="page"]:hover {
  background-color: color-mix(in srgb, var(--color-hover) 14%, transparent) !important;
  color: var(--color-hover) !important;
}
aside nav a:hover svg,
aside nav a:hover i,
aside nav button.nav-group-toggle:hover svg,
aside nav button.nav-group-toggle:hover i,
aside nav a.bg-primary-container:hover svg,
aside nav a.bg-primary-container:hover i,
aside nav a[aria-current="page"]:hover svg,
aside nav a[aria-current="page"]:hover i {
  color: var(--color-hover) !important;
}`;
}

export function googleFontsHref(fontFamily: string) {
  const family = fontFamily.trim().replaceAll(" ", "+");
  return `https://fonts.googleapis.com/css2?family=${family}:wght@400;500;600;700&display=swap`;
}
