// Edit this file to rebrand the whole system for a new client.
export const brand = {
  name: "Hardware Store",          // shown in header and browser tab
  tagline: "Inventory & Sales",
  logo: "/logo.svg",               // replace public/logo.svg (or point to any image path)
  currency: "₱",
  locale: "en-PH",
  colors: {
    primary: "#244558",   onPrimary: "#ffffff",   // header, active tabs
    accent: "#f2b705",    onAccent: "#1b2a33",    // main buttons
    bg: "#f3f4f2", surface: "#ffffff",
    text: "#1b2a33", muted: "#5d6b73", line: "#d9dedb",
    ok: "#2e7d4f", low: "#b26a00", out: "#b3261e",
  },
  fonts: { heading: "Barlow Condensed", body: "Barlow" },  // any Google Font name
  radius: "8px",
  defaultMinStock: 10,              // default "warn me at or below" for new products
};
