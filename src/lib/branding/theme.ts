export type BrandingTheme = {
  companyName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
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
  primaryColor: "#4F46E5",
  secondaryColor: "#0F172A",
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
  --color-primary: ${theme.primaryColor};
  --color-on-surface: ${theme.secondaryColor};
  --brand-font-family: ${family};
  --brand-paragraph-size: ${theme.paragraphSize};
  --brand-h1-size: ${theme.h1Size};
  --brand-h2-size: ${theme.h2Size};
  --brand-h3-size: ${theme.h3Size};
  --brand-h4-size: ${theme.h4Size};
  --brand-h5-size: ${theme.h5Size};
  --brand-h6-size: ${theme.h6Size};
}
body, .font-body, .font-title, .font-section, .font-label, .font-supporting, .font-kpi {
  font-family: var(--brand-font-family) !important;
}
p, .text-body-md { font-size: var(--brand-paragraph-size) !important; }
h1, .text-page-title { font-size: var(--brand-h1-size) !important; }
h2, .text-section-heading { font-size: var(--brand-h2-size) !important; }
h3 { font-size: var(--brand-h3-size) !important; }
h4, .text-card-title { font-size: var(--brand-h4-size) !important; }
h5, .text-label-md { font-size: var(--brand-h5-size) !important; }
h6, .text-supporting-sm { font-size: var(--brand-h6-size) !important; }
.bg-primary { background-color: ${theme.primaryColor} !important; }
.text-primary { color: ${theme.primaryColor} !important; }
.hover\\:bg-primary-hover:hover { background-color: ${theme.primaryColor} !important; filter: brightness(0.92); }
.border-primary, .focus\\:border-primary:focus { border-color: ${theme.primaryColor} !important; }
.text-on-surface { color: ${theme.secondaryColor} !important; }`;
}

export function googleFontsHref(fontFamily: string) {
  const family = fontFamily.trim().replaceAll(" ", "+");
  return `https://fonts.googleapis.com/css2?family=${family}:wght@400;500;600;700&display=swap`;
}
