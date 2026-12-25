import { describe, expect, it } from "vitest";
import { addEntry, dayView, entryFrom } from "@/lib/myday";
import { parseLabel } from "@/lib/sig";

const metformin = parseLabel("METFORMIN HCL 500 MG TABLET\nTAKE TWO TABLETS BY MOUTH TWICE DAILY WITH MEALS\nQTY:120");
const lisinopril = parseLabel("LISINOPRIL 10 MG TABLET\nTAKE ONE TABLET BY MOUTH ONCE DAILY\nQTY:30");
const ibuprofen = parseLabel("IBUPROFEN 400 MG TABLET\nTAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN\nQTY:20");
const vague = parseLabel("SOMETHING 5 MG\nUSE AS DIRECTED");

describe("My day", () => {
  it("builds entries only from labels with a schedule", () => {
    expect(entryFrom(metformin, "Metformin")).not.toBeNull();
    expect(entryFrom(vague, "Something")).toBeNull();
    expect(entryFrom(ibuprofen, "Ibuprofen")!.asNeeded).toBe(true);
  });
  it("merges medicines into one day by time slot", () => {
    let list = addEntry([], entryFrom(metformin, "Metformin")!);
    list = addEntry(list, entryFrom(lisinopril, "Lisinopril")!);
    list = addEntry(list, entryFrom(ibuprofen, "Ibuprofen")!);
    const v = dayView(list);
    expect(v.bySlot.morning.map((x) => x.name)).toEqual(["Metformin 500 mg", "Lisinopril 10 mg"]);
    expect(v.bySlot.morning[0].amount).toBe("2 tablets");
    expect(v.bySlot.evening.map((x) => x.name)).toEqual(["Metformin 500 mg"]);
    expect(v.asNeeded.map((e) => e.name)).toEqual(["Ibuprofen 400 mg"]);
    expect(v.busiest).toEqual({ slot: "morning", count: 2 });
    expect(v.speech).toMatch(/^In the morning: 2 tablets of Metformin 500 mg, and 1 tablet of Lisinopril 10 mg\./);
  });
  it("does not duplicate the same label added twice", () => {
    const e = entryFrom(metformin, "Metformin")!;
    expect(addEntry(addEntry([], e), e)).toHaveLength(1);
  });
});

describe("names", () => {
  it("tidies all-caps label names and keys entries by the label's own name", async () => {
    const { tidyName } = await import("@/lib/myday");
    expect(tidyName("METFORMIN HCL")).toBe("Metformin Hcl");
    expect(tidyName("Metformin Hydrochloride")).toBe("Metformin Hydrochloride");
    expect(entryFrom(metformin, "METFORMIN HCL")!.id).toBe(entryFrom(metformin, "Metformin Hydrochloride")!.id);
  });
});

import { parseLabel as PL } from "@/lib/sig";
import { entryFrom as EF, dayView as DV } from "@/lib/myday";
describe("not-daily medicines in My day", () => {
  it("a weekly tablet is listed apart, never in the morning box", () => {
    const e = EF(PL("ALENDRONATE 70 MG TABLET\nTAKE 1 TABLET BY MOUTH ONCE A WEEK ON SUNDAY"), "Alendronate")!;
    expect(e.notDaily).toBe(true);
    expect(e.slots).toEqual([]);
    const v = DV([e]);
    expect(v.bySlot.morning).toHaveLength(0);
    expect(v.notDaily).toHaveLength(1);
    expect(v.speech).toContain("Not every day: Alendronate 70 mg, 1 tablet once a week, on Sunday.");
  });
  it("a patch every 72 hours can still be added", () => {
    expect(EF(PL("TAKE 1 TABLET BY MOUTH EVERY 72 HOURS"), "X")?.notDaily).toBe(true);
  });
});
