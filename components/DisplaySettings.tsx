"use client";
import { useEffect, useState } from "react";

import { SETTINGS_KEY } from "@/lib/settings";
export { SETTINGS_SCRIPT } from "@/lib/settings";
type Size = "m" | "l" | "xl";

/** Text size and high contrast, on every page, remembered on this device. */
export function DisplaySettings() {
  const [size, setSize] = useState<Size>("m");
  const [contrast, setContrast] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
      if (s.size === "l" || s.size === "xl") setSize(s.size);
      if (s.contrast) setContrast(true);
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.size = size;
    document.documentElement.dataset.contrast = contrast ? "high" : "normal";
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ size, contrast })); } catch {}
  }, [size, contrast, ready]);
  return (
    <div role="group" aria-label="Display settings" className="flex flex-wrap items-center gap-2">
      <span className="font-bold">Text size</span>
      {(["m", "l", "xl"] as const).map((s, i) => (
        <button key={s} type="button" className="btn btn-ghost !min-h-11 !min-w-12 !px-3" aria-pressed={size === s} onClick={() => setSize(s)} aria-label={["Normal text", "Large text", "Largest text"][i]}>
          <span aria-hidden="true" style={{ fontSize: ["1rem", "1.2rem", "1.45rem"][i] }}>A</span>
        </button>
      ))}
      <button type="button" className="btn btn-ghost !min-h-11" aria-pressed={contrast} onClick={() => setContrast(!contrast)}>High contrast</button>
    </div>
  );
}
