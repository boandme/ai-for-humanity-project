import localFont from "next/font/local";

// Atkinson Hyperlegible was drawn for readers with low vision. Self-hosted (SIL OFL, see fonts/).
export const sans = localFont({ variable: "--ff-sans", display: "swap", src: [
  { path: "./fonts/atkinson-hyperlegible-latin-400-normal.woff2", weight: "400", style: "normal" },
  { path: "./fonts/atkinson-hyperlegible-latin-700-normal.woff2", weight: "700", style: "normal" },
] });
