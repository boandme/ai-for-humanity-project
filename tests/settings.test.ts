import { describe, expect, it } from "vitest";
import { runInNewContext } from "node:vm";
import { SETTINGS_KEY, SETTINGS_SCRIPT } from "@/lib/settings";

function run(stored: string | null) {
  const documentElement = { dataset: {} as Record<string, string> };
  runInNewContext(SETTINGS_SCRIPT, {
    localStorage: { getItem: (k: string) => (k === SETTINGS_KEY ? stored : null) },
    document: { documentElement },
    JSON,
  });
  return documentElement.dataset;
}

describe("display settings applied before first paint", () => {
  it("applies a saved large size and high contrast", () => {
    expect(run(JSON.stringify({ size: "xl", contrast: true }))).toEqual({ size: "xl", contrast: "high" });
  });
  it("leaves the page alone with nothing saved or a broken value", () => {
    expect(run(null)).toEqual({});
    expect(run("{not json")).toEqual({});
  });
});
