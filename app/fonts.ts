import { Atkinson_Hyperlegible } from "next/font/google";

// Atkinson Hyperlegible was drawn for readers with low vision. Bundled at build time.
export const sans = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], variable: "--ff-sans", display: "swap" });
