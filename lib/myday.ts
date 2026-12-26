import { dailyPlan, MEASURED, type ParsedLabel, type Slot } from "./sig";

export const SLOTS: Slot[] = ["morning", "midday", "evening", "bedtime"];

/** One medicine saved to "My day". Built only from what its label says. */
export interface DayEntry {
  id: string;
  name: string;
  amount: { min: number; max: number };
  form: string;
  slots: Slot[];
  asNeeded: boolean;
  /** weekly, every other day, every few days: listed apart, never in the daily boxes */
  notDaily?: boolean;
  /** the card's sentence, e.g. "Take 2 tablets, 2 times a day." */
  sentence: string;
  food?: string;
}

const plural = (u: string, n: number) => (n === 1 || MEASURED.has(u) ? u : u === "suppository" ? "suppositories" : `${u}s`);
export const amountText = (e: Pick<DayEntry, "amount" | "form">) => {
  const { min, max } = e.amount;
  const n = (x: number) => (MEASURED.has(e.form) ? String(x) : x === 0.5 ? "½" : x === 0.25 ? "¼" : x === 0.75 ? "¾" : x > 1 && x % 1 === 0.5 ? `${Math.floor(x)}½` : x > 1 && x % 1 === 0.25 ? `${Math.floor(x)}¼` : x > 1 && x % 1 === 0.75 ? `${Math.floor(x)}¾` : String(x));
  return min === max ? `${n(min)} ${plural(e.form, min)}` : `${n(min)}–${n(max)} ${plural(e.form, max)}`;
};

/** "METFORMIN HCL" → "Metformin Hcl"; names already in mixed case are kept. */
export const tidyName = (n: string) => (n === n.toUpperCase() ? n.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : n);

/** Make an entry from a parsed label, or null when the card has no schedule to add. */
export function entryFrom(p: ParsedLabel, name: string): DayEntry | null {
  const plan = dailyPlan(p);
  if (!plan.ok || !p.amount || !plan.sentence) return null;
  const asNeeded = !!p.asNeeded;
  const notDaily = !asNeeded && p.frequency?.value.perDay === null;
  const slots = asNeeded || notDaily ? [] : plan.slots ?? [];
  if (!asNeeded && !notDaily && slots.length === 0) return null;
  const strength = p.drug?.value.strength?.toLowerCase();
  name = tidyName(name);
  return {
    id: `${p.drug?.value.name ?? name}|${strength ?? ""}|${p.instruction ?? ""}`,
    name: strength ? `${name} ${strength}` : name,
    amount: p.amount.value,
    form: p.form?.value ?? "dose",
    slots,
    asNeeded,
    ...(notDaily ? { notDaily: true } : {}),
    sentence: plan.sentence,
    food: p.food?.value,
  };
}

/** Add or replace (same medicine, strength and instruction) without duplicates. */
export function addEntry(list: DayEntry[], e: DayEntry): DayEntry[] {
  return [...list.filter((x) => x.id !== e.id), e];
}

export interface DayView {
  bySlot: Record<Slot, { name: string; amount: string; food?: string }[]>;
  asNeeded: DayEntry[];
  notDaily: DayEntry[];
  /** most separate medicines at any one time of day */
  busiest: { slot: Slot; count: number } | null;
  speech: string;
}

const SLOT_WORD: Record<Slot, string> = { morning: "In the morning", midday: "At midday", evening: "In the evening", bedtime: "At bedtime" };

export function dayView(list: DayEntry[]): DayView {
  const bySlot = Object.fromEntries(SLOTS.map((s) => [s, [] as DayView["bySlot"][Slot]])) as DayView["bySlot"];
  for (const e of list) for (const s of e.slots) bySlot[s].push({ name: e.name, amount: amountText(e), food: e.food });
  const asNeeded = list.filter((e) => e.asNeeded);
  const notDaily = list.filter((e) => e.notDaily);
  let busiest: DayView["busiest"] = null;
  for (const s of SLOTS) if (bySlot[s].length && (!busiest || bySlot[s].length > busiest.count)) busiest = { slot: s, count: bySlot[s].length };
  const parts = SLOTS.filter((s) => bySlot[s].length).map((s) => `${SLOT_WORD[s]}: ${bySlot[s].map((x) => `${x.amount} of ${x.name}`).join(", and ")}.`);
  if (notDaily.length) parts.push(`Not every day: ${notDaily.map((e) => `${e.name}, ${e.sentence.replace(/^\w+ /, "").replace(/\.$/, "")}`).join("; ")}.`);
  if (asNeeded.length) parts.push(`Only when needed: ${asNeeded.map((e) => e.name).join(", ")}.`);
  return { bySlot, asNeeded, notDaily, busiest, speech: parts.join(" ") };
}
