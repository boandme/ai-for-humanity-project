import { describe, expect, it } from "vitest";
import { cleanOcr, dailyPlan, daysInBottle, parseInstruction, parseLabel } from "@/lib/sig";

const P = (s: string) => parseInstruction(s.toUpperCase());

describe("sig phrasings", () => {
  const cases: [string, number, number | null, string][] = [
    ["Take 1 tablet by mouth once daily", 1, 1, "tablet"],
    ["TAKE TWO TABLETS BY MOUTH TWICE DAILY", 2, 2, "tablet"],
    ["Take one capsule by mouth three times a day for 10 days", 1, 3, "capsule"],
    ["take 1 tab po bid", 1, 2, "tablet"],
    ["Take 1 tablet by mouth every 6 hours", 1, 4, "tablet"],
    ["Take 1 tablet by mouth every 8 hours", 1, 3, "tablet"],
    ["Inhale 2 puffs by mouth four times daily", 2, 4, "puff"],
    ["Instill 1 drop into each eye at bedtime", 1, 1, "drop"],
    ["Take 1/2 tablet by mouth every morning", 0.5, 1, "tablet"],
    ["Take 1 tablet by mouth once a week", 1, null, "tablet"],
    ["Take 10 mL by mouth twice a day", 10, 2, "mL"],
  ];
  for (const [s, amt, perDay, form] of cases) {
    it(s, () => {
      const p = P(s);
      expect(p.amount?.value.min).toBe(amt);
      expect(p.frequency?.value.perDay ?? null).toBe(perDay);
      expect(p.form?.value).toBe(form);
    });
  }
  it("ranges and as-needed with a maximum", () => {
    const p = P("Take 1 to 2 tablets by mouth every 4 to 6 hours as needed for pain. Do not exceed 8 tablets in 24 hours");
    expect(p.amount?.value).toEqual({ min: 1, max: 2 });
    expect(p.asNeeded?.value.reason).toBe("pain");
    expect(p.maxPerDay?.value).toBe(8);
    expect(p.frequency?.value.everyHours).toBe(4);
  });
  it("slots follow the frequency and time of day", () => {
    expect(P("Take 1 tablet daily").slots?.value).toEqual(["morning"]);
    expect(P("Take 1 tablet by mouth at bedtime").slots?.value).toEqual(["bedtime"]);
    expect(P("Take 1 tablet twice daily").slots?.value).toEqual(["morning", "evening"]);
    expect(P("Take 1 tablet four times a day").slots?.value).toEqual(["morning", "midday", "evening", "bedtime"]);
  });
  it("food instructions", () => {
    expect(P("Take 1 tablet by mouth twice daily with food").food?.value).toBe("with food");
    expect(P("Take 1 tablet by mouth every morning on an empty stomach").food?.value).toBe("on an empty stomach");
  });
});

describe("the Davis et al. example", () => {
  it("states the daily total explicitly: 2 tablets twice daily is 4 tablets a day", () => {
    const p = parseLabel("TAKE TWO TABLETS BY MOUTH TWICE DAILY");
    const plan = dailyPlan(p);
    expect(plan.ok).toBe(true);
    expect(plan.perDay).toEqual({ min: 4, max: 4 });
    expect(plan.sentence).toContain("4 tablets a day");
  });
});

describe("whole labels and OCR noise", () => {
  const label = `SAMPLE PHARMACY  (555) 010-0000
RX# 0012345   DR. A. EXAMPLE
JORDAN SAMPLE
LISINOPRIL 10 MG TABLET
TAKE l TABLET BY MOUTH
ONCE DAILY
QTY: 30   REFILLS: 2
MAY CAUSE DIZZINESS`;
  it("finds drug, strength, instruction across lines, quantity, refills and warnings", () => {
    const p = parseLabel(label);
    expect(p.drug?.value.name).toBe("LISINOPRIL");
    expect(p.drug?.value.strength).toBe("10 MG");
    expect(p.instruction).toBe("TAKE 1 TABLET BY MOUTH ONCE DAILY");
    expect(p.quantity?.value).toBe(30);
    expect(p.refills?.value).toBe(2);
    expect(p.warnings).toContain("May cause drowsiness or dizziness");
    expect(p.fixes.length).toBe(1);
  });
  it("cleans common OCR confusions", () => {
    expect(cleanOcr("TAKE I CAPSULE").text).toBe("TAKE 1 CAPSULE");
    expect(cleanOcr("QTY: 3O").text).toBe("QTY: 30");
  });
  it("refuses to make a plan when key parts are missing", () => {
    const plan = dailyPlan(parseLabel("LISINOPRIL 10 MG\nUSE AS DIRECTED"));
    expect(plan.ok).toBe(false);
    expect(plan.reasons.join(" ")).toMatch(/amount|often/);
  });
  it("as-needed medicines get no fixed schedule", () => {
    const plan = dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN"));
    expect(plan.slots).toEqual([]);
    expect(plan.sentence).toContain("only when needed for pain");
  });
});

describe("auxiliary stickers", () => {
  it("picks up a food instruction printed on a sticker rather than in the sig", () => {
    const p = parseLabel("IBUPROFEN 600 MG TABLET\nTAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN\nQTY: 20\nTAKE WITH FOOD OR MILK");
    expect(p.food?.value).toBe("with food or milk");
  });
});

describe("labels that must not be folded into one plan", () => {
  const L = (s: string) => dailyPlan(parseLabel(s));
  it("split doses: 1 in the morning and 2 at bedtime is refused, not read as 1 at bedtime", () => {
    const plan = L("TAKE 1 TABLET BY MOUTH IN THE MORNING AND 2 TABLETS AT BEDTIME");
    expect(plan.ok).toBe(false);
    expect(plan.reasons.join(" ")).toMatch(/more than one step or amount/);
  });
  it("a loading dose then a daily dose is refused", () => {
    expect(L("TAKE 2 TABLETS BY MOUTH ON DAY 1, THEN TAKE 1 TABLET DAILY FOR 4 DAYS").ok).toBe(false);
  });
  it("a taper is refused", () => {
    expect(L("TAKE 4 TABLETS DAILY FOR 3 DAYS THEN DECREASE BY 1 TABLET EVERY 3 DAYS").ok).toBe(false);
  });
  it("a range of hours without as-needed is refused", () => {
    expect(L("TAKE 1 TABLET BY MOUTH EVERY 4 TO 6 HOURS").ok).toBe(false);
  });
  it("ordinary labels are still read", () => {
    expect(L("TAKE 1 CAPSULE BY MOUTH THREE TIMES A DAY FOR 10 DAYS").ok).toBe(true);
    expect(L("TAKE 1 TABLET BY MOUTH DAILY. DO NOT EXCEED 1 TABLET PER DAY").ok).toBe(true);
  });
});

describe("amounts and wording", () => {
  it("one-half tablet is half a tablet, not a range from 1 to half", () => {
    const p = P("Take one-half tablet by mouth twice daily");
    expect(p.amount?.value).toEqual({ min: 0.5, max: 0.5 });
    expect(dailyPlan(parseLabel("TAKE ONE-HALF TABLET BY MOUTH TWICE DAILY")).sentence).toBe(
      "Take half a tablet, 2 times a day. That is 1 tablet a day.",
    );
  });
  it("half a tablet is singular", () => {
    expect(dailyPlan(parseLabel("TAKE 1/2 TABLET BY MOUTH DAILY")).sentence).toBe("Take half a tablet, once a day.");
  });
  it("keeps the full range of hours for as-needed medicines", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TO 2 TABLETS BY MOUTH EVERY 4 TO 6 HOURS AS NEEDED FOR PAIN")).sentence).toContain("every 4 to 6 hours");
  });
  it("keeps the day of a weekly dose", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ONCE A WEEK ON SUNDAY")).sentence).toBe("Take 1 tablet once a week, on Sunday.");
  });
});

describe("counting the day right", () => {
  const S = (s: string) => dailyPlan(parseLabel(s)).sentence;
  it("one drop in each eye twice a day is 4 drops in all, not 2", () => {
    expect(S("INSTILL 1 DROP INTO EACH EYE TWICE DAILY")).toBe("Instill 1 drop in each eye, 2 times a day. That is 2 drops a day in each eye, 4 drops in all.");
    expect(S("USE 2 SPRAYS IN EACH NOSTRIL ONCE DAILY")).toContain("4 sprays in all");
  });
  it("one ear is counted once", () => {
    expect(S("INSTILL 2 DROPS INTO THE LEFT EAR THREE TIMES A DAY")).toBe("Instill 2 drops in the left ear, 3 times a day. That is 6 drops a day.");
  });
  it("every 72 hours is every 3 days, never 0 a day", () => {
    expect(S("APPLY 1 PATCH TO SKIN EVERY 72 HOURS")).toBe("Apply 1 patch every 72 hours (every 3 days).");
    expect(S("TAKE 1 TABLET BY MOUTH EVERY 48 HOURS")).not.toMatch(/0 tablet/);
  });
});

describe("more wordings", () => {
  const S = (s: string) => dailyPlan(parseLabel(s));
  it("every morning and evening is twice a day, not once in the morning", () => {
    const p = S("TAKE 1 TABLET BY MOUTH EVERY MORNING AND EVENING");
    expect(p.perDay).toEqual({ min: 2, max: 2 });
    expect(p.slots).toEqual(["morning", "evening"]);
    expect(S("TAKE 1 TABLET IN THE MORNING AND AT BEDTIME").slots).toEqual(["morning", "bedtime"]);
  });
  it("an exception day is refused", () => {
    expect(S("TAKE 1 TABLET BY MOUTH TWICE DAILY EXCEPT SUNDAY").ok).toBe(false);
  });
  it("x 7 days is a duration, and half-to-one reads well", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY X 7 DAYS").duration?.value).toBe("for 7 days");
    expect(S("TAKE 1/2 TO 1 TABLET AT BEDTIME").sentence).toBe("Take ½ to 1 tablet, once a day at bedtime.");
  });
});

describe("waking hours and liquids", () => {
  const S = (s: string) => dailyPlan(parseLabel(s));
  it("every 4 hours while awake is refused, not counted as 6 a day", () => {
    const p = S("TAKE 1 TABLET BY MOUTH EVERY 4 HOURS WHILE AWAKE");
    expect(p.ok).toBe(false);
    expect(p.reasons.join(" ")).toMatch(/waking hours/);
  });
  it("half a millilitre is 0.5 mL", () => {
    expect(S("INJECT 0.5 ML SUBCUTANEOUSLY ONCE WEEKLY").sentence).toBe("Inject 0.5 mL once a week.");
  });
});

describe("each eye, when needed or weekly", () => {
  it("keeps 'in each eye' in as-needed and not-daily sentences", () => {
    expect(dailyPlan(parseLabel("INSTILL 1 DROP INTO EACH EYE EVERY 6 HOURS AS NEEDED FOR ITCHING")).sentence).toContain("1 drop in each eye every 6 hours only when needed");
    expect(dailyPlan(parseLabel("INSTILL 1 DROP INTO BOTH EYES ONCE A WEEK")).sentence).toBe("Instill 1 drop in each eye once a week.");
  });
});

describe("warnings that are not steps", () => {
  it("'do not increase the dose' is a warning, not a second step", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY. DO NOT INCREASE DOSE")).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY, INCREASE TO 2 TABLETS AFTER 1 WEEK")).ok).toBe(false);
  });
});

describe("amount is the first number after the verb", () => {
  it("does not read the hours range as the dose", () => {
    const p = parseLabel("TAKE 1 TABLET BY MOUTH EVERY 4 TO 6 HOURS AS NEEDED FOR PAIN");
    expect(p.amount?.value).toEqual({ min: 1, max: 1 });
    expect(dailyPlan(p).sentence).toBe("Take 1 tablet every 4 to 6 hours only when needed for pain.");
  });
  it("still reads a dose range", () => {
    expect(parseLabel("TAKE 1 TO 2 TABLETS BY MOUTH EVERY 4 TO 6 HOURS AS NEEDED").amount?.value).toEqual({ min: 1, max: 2 });
  });
});

describe("PRN without 'for', and 'as needed' followed by more text", () => {
  it("TID PRN NAUSEA is as needed, not a fixed schedule", () => {
    const d = dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TID PRN NAUSEA"));
    expect(d.slots).toEqual([]);
    expect(d.sentence).toBe("Take 1 tablet 3 times a day only when needed for nausea.");
  });
  it("as needed with a warning after it", () => {
    const p = parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN MAY CAUSE DROWSINESS");
    expect(p.asNeeded).toBeDefined();
    expect(dailyPlan(p).slots).toEqual([]);
  });
});

describe("a clock time places a once-daily dose", () => {
  it("8 PM is evening, 10 PM bedtime, 8 AM morning", () => {
    expect(dailyPlan(parseLabel("TAKE 1 CAPSULE BY MOUTH DAILY AT 8 PM")).slots).toEqual(["evening"]);
    expect(dailyPlan(parseLabel("TAKE 1 CAPSULE BY MOUTH DAILY AT 10PM")).slots).toEqual(["bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 CAPSULE BY MOUTH DAILY AT 8 AM")).slots).toEqual(["morning"]);
  });
});

describe("more label phrasings", () => {
  it("every 4-6 hours with no spaces", () => {
    expect(parseLabel("TAKE 2 TABLETS BY MOUTH EVERY 4-6 HOURS PRN").frequency?.value).toMatchObject({ everyHours: 4, everyHoursMax: 6 });
  });
  it("the as-needed reason stops at a warning", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN MAY CAUSE DROWSINESS").asNeeded?.value.reason).toBe("pain");
  });
  it("before bedtime and before breakfast", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 1 HOUR BEFORE BEDTIME")).slots).toEqual(["bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 30 MINUTES BEFORE BREAKFAST")).slots).toEqual(["morning"]);
    const bd = parseLabel("TAKE 1 TABLET BY MOUTH BEFORE BREAKFAST AND DINNER");
    expect(dailyPlan(bd).slots).toEqual(["morning", "evening"]);
    expect(bd.food?.value).toBe("before breakfast and dinner");
  });
});

describe("sticker lines that start with a verb", () => {
  it("skips TAKE WITH FOOD, USE CAUTION and USE BEFORE for the real instruction", () => {
    const a = parseLabel("CVS PHARMACY\nTAKE WITH FOOD\nMETFORMIN 500 MG TABLET\nTAKE 2 TABLETS BY MOUTH TWICE DAILY\nQTY 120");
    expect(a.instruction).toBe("TAKE 2 TABLETS BY MOUTH TWICE DAILY");
    expect(a.food?.value).toBe("with food");
    expect(parseLabel("USE BEFORE 12/01/2027\nLISINOPRIL 10 MG\nTAKE 1 TABLET BY MOUTH DAILY").instruction).toBe("TAKE 1 TABLET BY MOUTH DAILY");
    expect(parseLabel("USE CAUTION WHEN DRIVING\nZOLPIDEM 5 MG\nTAKE 1 TABLET BY MOUTH AT BEDTIME AS NEEDED FOR SLEEP").asNeeded?.value.reason).toBe("sleep");
  });
  it("keeps 'or as directed' visible", () => {
    expect(dailyPlan(parseLabel("WARFARIN 5 MG\nTAKE 1 TABLET BY MOUTH DAILY\nOR AS DIRECTED BY YOUR DOCTOR")).sentence).toMatch(/also says "as directed"/);
  });
});

describe("OCR inside dosing words and 2X DAILY", () => {
  it("TW1CE and TWlCE are twice, not once", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TW1CE DAILY")).perDay).toEqual({ min: 2, max: 2 });
    const p = parseLabel("TAKE 2 TABLETS BY MOUTH TWlCE DAILY");
    expect(dailyPlan(p).perDay).toEqual({ min: 4, max: 4 });
    expect(p.fixes.join(" ")).toMatch(/as "TWICE"/);
  });
  it("2X DAILY and 3X A DAY", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 2X DAILY")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 3 X A DAY")).perDay).toEqual({ min: 3, max: 3 });
  });
  it("an unreadable count next to DAILY is refused, not read as once a day", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWXCE DAILY")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH SEVERAL TIMES DAILY")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH AT THE SAME TIME DAILY")).perDay).toEqual({ min: 1, max: 1 });
    expect(dailyPlan(parseLabel("TAKE TWO TABLETS BY MOUTH DAILY")).perDay).toEqual({ min: 2, max: 2 });
  });
  it("digits inside HOURS, MOUTH, DAILY", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 H0URS").frequency?.value.everyHours).toBe(6);
    expect(parseLabel("TAKE 1 TABLET BY M0UTH DA1LY").frequency?.value.perDay).toBe(1);
  });
});

describe("doses written in mg, and other forms", () => {
  it("500 MG is 500 mg, never 500 doses", () => {
    expect(dailyPlan(parseLabel("TAKE 500 MG BY MOUTH TWICE DAILY")).sentence).toBe("Take 500 mg, 2 times a day. That is 1000 mg a day.");
    expect(parseLabel("TAKE 500 MG (1 TABLET) BY MOUTH DAILY").form?.value).toBe("mg");
    expect(parseLabel("TAKE 1 TABLET (500 MG) BY MOUTH DAILY").form?.value).toBe("tablet");
  });
  it("suppositories and packets", () => {
    expect(dailyPlan(parseLabel("INSERT 1 SUPPOSITORY RECTALLY AT BEDTIME")).sentence).toBe("Insert 1 suppository, once a day at bedtime.");
    expect(dailyPlan(parseLabel("TAKE 2 PACKETS BY MOUTH DAILY")).sentence).toBe("Take 2 packets, once a day.");
  });
});

describe("daily limits, however the label words them", () => {
  const lim = (s: string) => dailyPlan(parseLabel(`TAKE 1 TABLET BY MOUTH EVERY 4 HOURS AS NEEDED FOR PAIN. ${s}`));
  it("reads MAX 6 TABLETS/DAY, MAXIMUM 6 TABLETS DAILY, 24 HRS, DO NOT TAKE MORE THAN, MAX DAILY DOSE", () => {
    for (const s of ["MAX 6 TABLETS/DAY", "MAXIMUM 6 TABLETS DAILY", "NOT TO EXCEED 6 TABLETS IN 24 HRS", "DO NOT TAKE MORE THAN 6 TABLETS IN 24 HOURS", "MAX DAILY DOSE 6 TABLETS"])
      expect(lim(s).sentence).toBe("Take 1 tablet every 4 hours only when needed for pain. No more than 6 tablets in 24 hours.");
  });
  it("says what the limit counts", () => {
    expect(dailyPlan(parseLabel("TAKE 2 TABLETS BY MOUTH EVERY 6 HOURS AS NEEDED. DO NOT EXCEED 4 DOSES IN 24 HOURS")).sentence).toMatch(/No more than 4 doses in 24 hours\.$/);
  });
  it("a limit it can't read is refused, never dropped", () => {
    const d = lim("MAX 6 TABLETS EVERY OTHER WEEK");
    expect(d.ok).toBe(false);
    expect(d.reasons.join(" ")).toMatch(/sets a limit ClearLabel couldn't read/);
  });
  it("a do-not-exceed-the-dose sticker is not a limit", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY\nDO NOT EXCEED RECOMMENDED DOSE")).ok).toBe(true);
  });
});

describe("named weekdays, every N days, and which eye", () => {
  it("EVERY MONDAY AND THURSDAY is twice a week, not once", () => {
    const p = parseLabel("TAKE 1 TABLET BY MOUTH EVERY MONDAY AND THURSDAY");
    expect(p.frequency?.value).toMatchObject({ perDay: null, perWeek: 2 });
    expect(dailyPlan(p).sentence).toBe("Take 1 tablet twice a week, on Monday and Thursday.");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ON MONDAY, WEDNESDAY AND FRIDAY")).sentence).toBe("Take 1 tablet 3 times a week, on Monday, Wednesday and Friday.");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY SUNDAY")).sentence).toBe("Take 1 tablet once a week, on Sunday.");
  });
  it("every 3 days has no daily total", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 3 DAYS")).sentence).toBe("Take 1 tablet every 3 days.");
  });
  it("keeps the left or right eye", () => {
    expect(dailyPlan(parseLabel("PLACE 1 DROP INTO RIGHT EYE TWICE DAILY")).sentence).toBe("Place 1 drop in the right eye, 2 times a day. That is 2 drops a day.");
  });
});

describe("meals named as the schedule", () => {
  it("with breakfast and dinner is twice a day; breakfast, lunch and dinner three times", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH WITH BREAKFAST AND DINNER")).slots).toEqual(["morning", "evening"]);
    expect(dailyPlan(parseLabel("TAKE 1 CAPSULE BY MOUTH WITH BREAKFAST, LUNCH AND DINNER")).perDay).toEqual({ min: 3, max: 3 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWICE DAILY WITH BREAKFAST AND DINNER")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH WITH BREAKFAST AND 1 TABLET WITH DINNER")).ok).toBe(false);
  });
});

describe("spacing notes and short route wording", () => {
  it("twice a day 12 hours apart is twice a day, not a second step", () => {
    const d = dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWICE A DAY 12 HOURS APART"));
    expect(d.ok).toBe(true);
    expect(d.perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 2 TABLETS ON DAY 1 THEN 1 TABLET DAILY")).ok).toBe(false);
    expect(dailyPlan(parseLabel("DAY 1: TAKE 2 TABLETS. DAY 2-5: TAKE 1 TABLET DAILY")).ok).toBe(false);
  });
  it("under tongue without 'the' is still under the tongue", () => {
    expect(parseLabel("PLACE 1 TABLET UNDER TONGUE DAILY").route?.value).toBe("under the tongue");
  });
});

describe("mixed numbers, times a week, and short forms", () => {
  it("one and one-half tablets is 1.5, never 1", () => {
    for (const l of ["TAKE ONE AND ONE-HALF TABLETS BY MOUTH DAILY", "TAKE 1 AND 1/2 TABLETS BY MOUTH DAILY", "TAKE 1 1/2 TABLETS BY MOUTH DAILY", "TAKE ONE AND A HALF TABLETS BY MOUTH DAILY"])
      expect(parseLabel(l).amount?.value, l).toEqual({ min: 1.5, max: 1.5 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET IN THE MORNING AND 1/2 TABLET AT BEDTIME")).ok).toBe(false);
  });
  it("twice weekly with no days is refused, not read as once a week", () => {
    for (const l of ["TAKE 1 TABLET BY MOUTH TWICE WEEKLY", "TAKE 1 TABLET BY MOUTH 2 TIMES PER WEEK", "TAKE 1 TABLET BY MOUTH THREE TIMES A WEEK"])
      expect(dailyPlan(parseLabel(l)).ok, l).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWICE A WEEK ON MONDAY AND THURSDAY")).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ONCE WEEKLY")).ok).toBe(true);
  });
  it("HS is bedtime, noon is midday, then stop ends the course", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH HS")).slots).toEqual(["bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT NOON")).slots).toEqual(["midday"]);
    const p = parseLabel("TAKE 1 CAPSULE BY MOUTH TWICE DAILY FOR 7 DAYS THEN STOP");
    expect(dailyPlan(p).ok).toBe(true);
    expect(p.duration?.value).toBe("for 7 days");
  });
  it("x 14d is a duration; with breakfast is kept as the food line", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH BID X 14D").duration?.value).toBe("for 14 days");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY WITH BREAKFAST").food?.value).toBe("with breakfast");
  });
});

describe("a second amount, quarters and spelled-out hours", () => {
  it("alternating doses and a second amount after a comma are refused", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY ALTERNATING WITH 2 TABLETS DAILY")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY, 2 TABLETS ON SUNDAY")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED. MAX 4 TABLETS PER DAY")).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 4 HOURS AS NEEDED, NOT TO EXCEED 5 TABLETS IN 24 HOURS")).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 500 MG (1 TABLET) BY MOUTH TWICE DAILY")).ok).toBe(true);
  });
  it("quarter tablets are read and said as quarters", () => {
    expect(dailyPlan(parseLabel("TAKE ONE-QUARTER TABLET BY MOUTH DAILY")).sentence).toBe("Take a quarter of a tablet, once a day.");
    expect(dailyPlan(parseLabel("TAKE 3/4 TABLET BY MOUTH DAILY")).sentence).toBe("Take three quarters of a tablet, once a day.");
  });
  it("every six hours spelled out is every 6 hours", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY SIX HOURS")).perDay).toEqual({ min: 4, max: 4 });
    expect(dailyPlan(parseLabel("TAKE TWO TABLETS BY MOUTH EVERY FOUR HOURS AS NEEDED")).sentence).toBe("Take 2 tablets every 4 hours only when needed.");
  });
});

describe("one and a half is said in words", () => {
  it("1.5 tablets reads as 1 and a half tablets", () => {
    expect(dailyPlan(parseLabel("TAKE 1 1/2 TABLETS BY MOUTH DAILY")).sentence).toBe("Take 1 and a half tablets, once a day.");
    expect(dailyPlan(parseLabel("TAKE 3/4 TABLET BY MOUTH TWICE DAILY")).sentence).toBe("Take three quarters of a tablet, 2 times a day. That is 1 and a half tablets a day.");
    expect(dailyPlan(parseLabel("TAKE 7.5 ML BY MOUTH TWICE DAILY")).sentence).toBe("Take 7.5 mL, 2 times a day. That is 15 mL a day.");
  });
});

describe("combination products", () => {
  it("keep both strengths and the whole name", () => {
    expect(parseLabel("OXYCODONE-ACETAMINOPHEN 5-325 MG\nTAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN").drug?.value).toEqual({ name: "OXYCODONE-ACETAMINOPHEN", strength: "5-325 MG" });
    expect(parseLabel("HYDROCODONE/APAP 10/325 TAB\nTAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED").drug?.value).toEqual({ name: "HYDROCODONE/APAP", strength: "10/325" });
    expect(parseLabel("SAMPLE PHARMACY\nDATE: 12/01/2026\nIBUPROFEN 600 MG TABLET\nTAKE 1 TABLET BY MOUTH DAILY").drug?.value).toEqual({ name: "IBUPROFEN", strength: "600 MG" });
  });
});

describe("warnings outside the known list", () => {
  it("are kept in the label's words, and limits are not repeated as warnings", () => {
    expect(parseLabel("ALENDRONATE 70 MG TABLET\nTAKE 1 TABLET BY MOUTH ONCE A WEEK ON SUNDAY MORNING WITH A FULL GLASS OF WATER. REMAIN UPRIGHT FOR 30 MINUTES").warnings).toContain("Remain upright for 30 minutes");
    expect(parseLabel("IBUPROFEN 800 MG TABLET\nTAKE 1 TABLET BY MOUTH 3 TIMES DAILY WITH FOOD\nDO NOT TAKE WITH OTHER NSAIDS").warnings).toEqual(["Do not take with other NSAIDs"]);
    const w = parseLabel("OXYCODONE 5 MG\nTAKE 1 TABLET EVERY 4 HOURS AS NEEDED FOR PAIN\nDO NOT EXCEED 6 TABLETS IN 24 HOURS\nMAY CAUSE DROWSINESS\nKEEP OUT OF REACH OF CHILDREN").warnings;
    expect(w).toEqual(["May cause drowsiness or dizziness"]);
  });
});

describe("clock times, meals and AM/PM", () => {
  it("two clock times are twice a day; three are three times", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT 9 AM AND 9 PM")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH AT 8 AM, 2 PM AND 8 PM")).slots).toEqual(["morning", "midday", "evening"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 3 TIMES DAILY AT 8 AM AND 8 PM")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT 8 PM")).slots).toEqual(["evening"]);
  });
  it("before meals and at bedtime is four times a day", () => {
    const d = dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH BEFORE MEALS AND AT BEDTIME"));
    expect(d.perDay).toEqual({ min: 4, max: 4 });
    expect(d.sentence).toContain("before meals and at bedtime");
  });
  it("QAM, QPM, AM and PM, and a single named meal", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH QAM")).slots).toEqual(["morning"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH QPM")).slots).toEqual(["evening"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH IN AM AND PM")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH WITH DINNER")).slots).toEqual(["evening"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH WITH LUNCH")).slots).toEqual(["midday"]);
    expect(parseLabel("TAKE 1 TABLET BY MOUTH WITH BREAKFAST AND DINNER").food?.value).toBe("with breakfast and dinner");
  });
});

describe("hyphenated mixed numbers and 'a tablet'", () => {
  it("1-1/2 tablets is one and a half; 1-2 tablets is a range; a tablet is one", () => {
    expect(parseLabel("TAKE 1-1/2 TABLETS BY MOUTH DAILY").amount?.value).toEqual({ min: 1.5, max: 1.5 });
    expect(parseLabel("TAKE 1-2 TABLETS BY MOUTH AT BEDTIME").amount?.value).toEqual({ min: 1, max: 2 });
    expect(parseLabel("TAKE A TABLET BY MOUTH DAILY").amount?.value).toEqual({ min: 1, max: 1 });
    expect(dailyPlan(parseLabel("APPLY A THIN LAYER TO AFFECTED AREA TWICE DAILY")).ok).toBe(false);
  });
});

describe("a schedule plus extra doses", () => {
  it("is refused, not shown as as-needed only", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWICE DAILY AND AS NEEDED")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY. MAY TAKE AN EXTRA TABLET AS NEEDED FOR SWELLING")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN")).ok).toBe(true);
  });
});

describe("eye and ear abbreviations on drop labels", () => {
  it("OU is both eyes, OS the left, AU both ears; OD is the right eye only next to drops", () => {
    expect(dailyPlan(parseLabel("INSTILL 1 DROP OU BID")).sentence).toBe("Instill 1 drop in each eye, 2 times a day. That is 2 drops a day in each eye, 4 drops in all.");
    expect(dailyPlan(parseLabel("INSTILL 1 DROP OS TID")).sentence).toContain("in the left eye");
    expect(dailyPlan(parseLabel("INSTILL 1 DROP OD QHS")).sentence).toContain("in the right eye");
    expect(dailyPlan(parseLabel("INSTILL 3 DROPS AU BID")).sentence).toContain("in each ear");
    expect(dailyPlan(parseLabel("USE 2 SPRAYS IN EACH NARE DAILY")).sentence).toContain("in each nostril");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH AS NEEDED FOR PAIN EVERY 6 HOURS")).ok).toBe(true);
  });
});

describe("HRS and spaced Q-hours", () => {
  it("are read as hours", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 12 HRS")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6HRS PRN")).sentence).toBe("Take 1 tablet every 6 hours only when needed.");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH Q 12 H")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET EVERY 6 HOURS AS NEEDED. NOT TO EXCEED 4 TABLETS IN 24 HRS")).sentence).toContain("No more than 4 tablets in 24 hours");
  });
});

describe("abbreviated weekdays and months", () => {
  it("MON, WED, FRI are the named days; 'for 3 months' is a duration; sun alone is not Sunday", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 3 TIMES WEEKLY ON MON, WED, FRI")).sentence).toBe("Take 1 tablet 3 times a week, on Monday, Wednesday and Friday.");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY FOR 3 MONTHS").duration?.value).toBe("for 3 months");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY. AVOID SUN")).sentence).toBe("Take 1 tablet, once a day.");
  });
});

describe("an exception day", () => {
  it("is refused with a reason that names it", () => {
    const d = dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY DAY EXCEPT SUNDAY"));
    expect(d.ok).toBe(false);
    expect(d.reasons[0]).toContain('("except sunday")');
  });
});

describe("what comes before the instruction", () => {
  it("SIG:, Directions:, a bullet or a number, or the drug line run into it", () => {
    for (const l of ["LISINOPRIL 10 MG TABLET\nSIG: TAKE 1 TABLET BY MOUTH DAILY", "LISINOPRIL 10 MG TABLET\nDirections: Take 1 tablet by mouth daily", "LISINOPRIL 10 MG TABLET\n* TAKE 1 TABLET BY MOUTH DAILY", "LISINOPRIL 10 MG TABLET\n1) TAKE 1 TABLET BY MOUTH DAILY", "LISINOPRIL 10MG TAB TAKE 1 TABLET BY MOUTH DAILY QTY 30"]) {
      const p = parseLabel(l);
      expect(dailyPlan(p).sentence, l).toBe("Take 1 tablet, once a day.");
      expect(p.drug?.value.name, l).toBe("LISINOPRIL");
    }
    expect(parseLabel("IBUPROFEN 600 MG TABLET\nTAKE 1 TABLET EVERY 6 HOURS AS NEEDED\nDO NOT TAKE 2 DOSES AT ONCE").instruction).toContain("EVERY 6 HOURS");
  });
});

describe("clock times that bound a window", () => {
  it("are not counted as doses", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH AS NEEDED BETWEEN 8 AM AND 8 PM")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 4 HOURS AS NEEDED. NOT BEFORE 6 AM OR AFTER 10 PM")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT 9 AM AND 9 PM")).perDay).toEqual({ min: 2, max: 2 });
  });
});

describe("a choice of meals", () => {
  it("with breakfast or dinner is not read as one of them", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH WITH BREAKFAST OR DINNER")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY WITH BREAKFAST OR DINNER")).sentence).toBe("Take 1 tablet, once a day.");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH WITH DINNER")).slots).toEqual(["evening"]);
  });
});

describe("timing and verbs a card must not lose", () => {
  it("an empty-stomach rule in hours is kept whole, never just 'after meals'", () => {
    expect(parseLabel("TAKE 1 CAPSULE BY MOUTH TWICE DAILY 1 HOUR BEFORE OR 2 HOURS AFTER MEALS").food?.value).toBe("1 hour before or 2 hours after meals");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY 2 HOURS AFTER MEALS").food?.value).toBe("2 hours after meals");
    expect(parseLabel("TAKE 1 TABLET 30 MINUTES BEFORE BREAKFAST").food?.value).toBe("30 minutes before breakfast");
  });
  it("swish and spit keeps 'and spit'; PUT is a dosing verb; a rinse line is kept", () => {
    expect(dailyPlan(parseLabel("SWISH AND SPIT 15 ML FOUR TIMES DAILY")).sentence).toMatch(/^Swish and spit 15 mL/);
    expect(dailyPlan(parseLabel("PUT 2 DROPS IN RIGHT EAR 3 TIMES DAILY")).ok).toBe(true);
    expect(parseLabel("INHALE 1 PUFF TWICE DAILY. RINSE MOUTH AFTER USE").warnings).toContain("Rinse mouth after use");
  });
  it("a single clock time is said, unless it bounds a window", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT 8 PM")).sentence).toBe("Take 1 tablet, once a day at 8 PM.");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY. DO NOT TAKE AFTER 6 PM")).sentence).toBe("Take 1 tablet, once a day.");
  });
});

describe("dotted abbreviations, every other night, minutes before a meal", () => {
  it("B.I.D. and Q.I.D. read like BID and QID", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO B.I.D.")).sentence).toBe("Take 1 tablet, 2 times a day. That is 2 tablets a day.");
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO Q.I.D.")).perDay).toEqual({ min: 4, max: 4 });
  });
  it("every other night is every other day at bedtime, and a bedtime on an every-other-day label is kept", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY OTHER NIGHT")).slots).toEqual(["bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY OTHER DAY AT BEDTIME")).slots).toEqual(["bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY OTHER DAY")).slots).toEqual(["morning"]);
  });
  it("'30 MIN BEFORE BREAKFAST' keeps the 30 minutes", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY 30 MIN BEFORE BREAKFAST").food?.value).toBe("30 minutes before breakfast");
  });
});

describe("every food and water rule on the line is kept", () => {
  it("levothyroxine, tamsulosin and alendronate wordings", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH EVERY MORNING ON AN EMPTY STOMACH 30-60 MINUTES BEFORE BREAKFAST").food?.value).toBe("on an empty stomach, 30 to 60 minutes before breakfast");
    expect(parseLabel("TAKE 1 CAPSULE BY MOUTH DAILY 30 MINUTES AFTER THE SAME MEAL EACH DAY").food?.value).toBe("30 minutes after the same meal each day");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH ONCE A WEEK ON MONDAY WITH A FULL GLASS OF WATER").food?.value).toBe("with a full glass of water");
  });
});

describe("sticker lines kept in the label's words", () => {
  it("alcohol, discolouring, sunlight, discard-after-opening and water stickers are not dropped", () => {
    const p = parseLabel("DOXYCYCLINE 100 MG CAP\nTAKE 1 CAPSULE BY MOUTH TWICE DAILY\nTHIS MEDICINE MAY MAKE YOU SENSITIVE TO SUNLIGHT\nMAY DISCOLOR URINE\nALCOHOL MAY INTENSIFY THIS EFFECT\nDISCARD 28 DAYS AFTER OPENING\nQTY: 20");
    expect(p.warnings).toEqual(expect.arrayContaining(["This medicine may make you sensitive to sunlight", "May discolor urine", "Alcohol may intensify this effect", "Discard 28 days after opening"]));
    expect(parseLabel("DOXYCYCLINE 100 MG CAP\nTAKE 1 CAPSULE BY MOUTH TWICE DAILY\nQTY: 20\nTAKE WITH PLENTY OF WATER").food?.value).toBe("with plenty of water");
  });
});

describe("grams, named days with a daily count, weekdays", () => {
  it("17 G is 17 g, never 17 doses", () => {
    expect(dailyPlan(parseLabel("TAKE 17 G BY MOUTH DAILY MIXED IN 8 OZ OF WATER")).sentence).toBe("Take 17 g, once a day.");
  });
  it("twice daily on named days is refused, not read as twice a week", () => {
    const d = dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWICE DAILY ON SATURDAY AND SUNDAY"));
    expect(d.ok).toBe(false);
    expect(d.reasons.join(" ")).toMatch(/twice daily on Saturday and Sunday/);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ON MONDAY AND THURSDAY")).sentence).toBe("Take 1 tablet twice a week, on Monday and Thursday.");
  });
  it("weekdays only is refused as leaving out days", () => {
    for (const l of ["TAKE 1 TABLET BY MOUTH DAILY ON WEEKDAYS", "TAKE 1 TABLET BY MOUTH DAILY MONDAY THROUGH FRIDAY", "TAKE 1 TAB PO QD MON-FRI"])
      expect(dailyPlan(parseLabel(l)).reasons.join(" ")).toMatch(/leaves out some days/);
  });
});

describe("numbers without a leading zero", () => {
  it("'.5 ML' is 0.5 mL and '.025 MG' is 0.025 mg, each shown as a fix", () => {
    const p = parseLabel("LEVOTHYROXINE .025 MG TABLET\nTAKE .5 ML BY MOUTH DAILY");
    expect(p.drug?.value.strength).toBe("0.025 MG");
    expect(dailyPlan(p).sentence).toBe("Take 0.5 mL, once a day.");
    expect(p.fixes).toContain('read ".5" as "0.5"');
  });
});

describe("how numbers and units are written", () => {
  it("'1,000 MG' is 1000 mg, never 1 mg; a number glued to its unit is read", () => {
    expect(dailyPlan(parseLabel("TAKE 1,000 MG BY MOUTH DAILY")).sentence).toBe("Take 1000 mg, once a day.");
    expect(dailyPlan(parseLabel("TAKE 2.5MG BY MOUTH DAILY")).sentence).toBe("Take 2.5 mg, once a day.");
    expect(parseLabel("ACETAMINOPHEN 1,000 MG TABLET\nTAKE 1 TABLET DAILY").drug?.value.strength).toBe("1000 MG");
  });
  it("MLS and CC are mL; TSPS are teaspoons; a dropperful is not a drop", () => {
    expect(dailyPlan(parseLabel("TAKE 10CC BY MOUTH TWICE DAILY")).sentence).toBe("Take 10 mL, 2 times a day. That is 20 mL a day.");
    expect(dailyPlan(parseLabel("TAKE 10 MLS BY MOUTH DAILY")).sentence).toBe("Take 10 mL, once a day.");
    expect(dailyPlan(parseLabel("TAKE 2 TSPS BY MOUTH DAILY")).sentence).toBe("Take 2 teaspoons, once a day.");
    expect(dailyPlan(parseLabel("GIVE 1 DROPPERFUL BY MOUTH DAILY")).sentence).toBe("Give 1 dropperful, once a day.");
  });
});

describe("typing and OCR slips in the timing", () => {
  it("TWICE-DAILY, TAKE1, EVERY8 HOURS and Q 8 HOURS are read", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH TWICE-DAILY")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE1 TABLET BY MOUTH DAILY")).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY8 HOURS")).perDay).toEqual({ min: 3, max: 3 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH Q 8 HOURS")).perDay).toEqual({ min: 3, max: 3 });
  });
});

describe("days in the bottle", () => {
  const days = (t: string) => { const p = parseLabel(t); return daysInBottle(p, dailyPlan(p)); };
  it("counts tablets and mL at a fixed daily amount", () => {
    expect(days("METFORMIN 500 MG TABLET\nTAKE 2 TABLETS BY MOUTH TWICE DAILY\nQTY: 120")).toBe(30);
    expect(days("AMOXICILLIN 250 MG/5 ML\nTAKE 5 ML BY MOUTH 3 TIMES DAILY\nQTY: 150 ML")).toBe(10);
  });
  it("says nothing for a dose in mg, drops against a bottle, as-needed or a range", () => {
    expect(days("TAKE 500 MG BY MOUTH TWICE DAILY\nQTY: 60")).toBeNull();
    expect(days("INSTILL 1 DROP IN BOTH EYES TWICE DAILY\nQTY: 5")).toBeNull();
    expect(days("TAKE 1 TABLET EVERY 6 HOURS AS NEEDED FOR PAIN\nQTY: 20")).toBeNull();
    expect(days("TAKE 1 TO 2 TABLETS AT BEDTIME\nQTY: 30")).toBeNull();
  });
});

describe("drug lines with per-spray or per-day strengths", () => {
  it("keeps the drug and its strength for sprays and patches, and digits inside a name", () => {
    const s = (d: string) => parseLabel(d + "\nUSE 1 SPRAY IN EACH NOSTRIL DAILY").drug?.value;
    expect(s("FLUTICASONE 50 MCG/ACT NASAL SPRAY")).toEqual({ name: "FLUTICASONE", strength: "50 MCG/ACT" });
    expect(s("ESTRADIOL 0.1 MG/24HR PATCH")).toEqual({ name: "ESTRADIOL", strength: "0.1 MG/24HR" });
    expect(s("VITAMIN D3 1,000 UNITS CAP")?.name).toBe("VITAMIN D3");
  });
});

describe("a range of times a day, and 'if pain'", () => {
  it("1-2 times daily is refused on a schedule and 'up to' when as needed", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 1-2 TIMES DAILY")).reasons.join(" ")).toMatch(/range of times a day/);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ONCE OR TWICE DAILY")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH 1-2 TIMES DAILY AS NEEDED")).sentence).toBe("Take 1 tablet 1 to 2 times a day only when needed.");
  });
  it("'if pain' and 'when required' are as needed, never a fixed schedule", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS IF PAIN").asNeeded?.value.reason).toBe("pain");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS WHEN REQUIRED")).slots).toEqual([]);
  });
});

describe("a sticker line never turns a schedule into as needed", () => {
  it("'CALL YOUR DOCTOR IF NEEDED' and 'DO NOT TAKE IF PAIN PERSISTS' leave a twice-daily schedule alone", () => {
    for (const w of ["CALL YOUR DOCTOR IF NEEDED", "DO NOT TAKE IF PAIN PERSISTS", "IF YOU MISS A DOSE, TAKE IT AS SOON AS YOU REMEMBER"]) {
      const d = dailyPlan(parseLabel(`METOPROLOL 25 MG TAB\nTAKE 1 TABLET BY MOUTH TWICE DAILY\n${w}\nQTY: 60`));
      expect(d.sentence).toBe("Take 1 tablet, 2 times a day. That is 2 tablets a day.");
    }
    expect(dailyPlan(parseLabel("IBUPROFEN 200 MG TAB\nTAKE 1 TABLET EVERY 6 HOURS AS NEEDED FOR PAIN\nDO NOT TAKE MORE THAN 4 TABLETS IN 24 HOURS")).sentence).toBe("Take 1 tablet every 6 hours only when needed for pain. No more than 4 tablets in 24 hours.");
  });
});

describe("what not to do never sets the schedule", () => {
  it("'DO NOT TAKE AT BEDTIME', 'DO NOT TAKE 2 TIMES A DAY' and 'DO NOT TAKE WITH FOOD' leave the card as the instruction says", () => {
    const d = (w: string) => { const p = parseLabel(`LISINOPRIL 10 MG TAB\nTAKE 1 TABLET BY MOUTH DAILY\n${w}\nQTY: 30`); return { plan: dailyPlan(p), food: p.food?.value, warnings: p.warnings }; };
    expect(d("DO NOT TAKE AT BEDTIME").plan.slots).toEqual(["morning"]);
    expect(d("DO NOT TAKE 2 TIMES A DAY").plan.sentence).toBe("Take 1 tablet, once a day.");
    const f = d("DO NOT TAKE WITH FOOD");
    expect(f.food).toBeUndefined();
    expect(f.warnings).toContain("Do not take with food");
    expect(d("DO NOT TAKE MORE THAN 1 TABLET IN 24 HOURS").plan.ok).toBe(true);
  });
});

describe("a count and times of day that disagree", () => {
  it("'TWICE DAILY AT BEDTIME' and 'ONCE DAILY AT BEDTIME AND IN THE MORNING' are refused; matching ones are read", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET TWICE DAILY AT BEDTIME")).reasons.join(" ")).toMatch(/times of day don't match/);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET ONCE DAILY AT BEDTIME AND IN THE MORNING")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET TWICE DAILY, IN THE MORNING AND AT BEDTIME")).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH EVERY EVENING AT 6 PM")).ok).toBe(true);
  });

  it("keeps when to start, every duration and a snack rule", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY STARTING TOMORROW").start?.value).toBe("tomorrow");
    expect(parseLabel("Take 1 tablet by mouth once weekly. Start on Monday").start?.value).toBe("on Monday");
    expect(parseLabel("TAKE 1 TABLET DAILY BEGINNING 1/5/27").start?.value).toBe("on 1/5/27");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY").start).toBeUndefined();
    expect(parseLabel("TAKE 1 TABLET BY MOUTH 3 TIMES DAILY FOR 7 DAYS. TAKE UNTIL ALL GONE").duration?.value).toBe("for 7 days, until all gone");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH WITH A SNACK AT BEDTIME").food?.value).toBe("with a snack");
    expect(parseLabel("TAKE 1 TABLET DAILY. DO NOT TAKE WITH A SNACK").food).toBeUndefined();
  });

  it("reads refills and quantity in the other ways labels print them", () => {
    const L = (x: string) => parseLabel(`METOPROLOL TARTRATE 25 MG TAB\nTAKE 1 TABLET BY MOUTH TWICE DAILY\n${x}`);
    expect(L("NO REFILLS").refills?.value).toBe(0);
    expect(L("RF: 3").refills?.value).toBe(3);
    expect(L("REFILLS LEFT: 0").refills?.value).toBe(0);
    expect(L("2 REFILLS BEFORE 01/01/27").refills?.value).toBe(2);
    expect(L("0 REFILLS REMAINING").refills?.value).toBe(0);
    expect(L("QTY 30 REFILLS 1").quantity?.value).toBe(30);
    expect(L("QTY 30 REFILLS 1").refills?.value).toBe(1);
    expect(L("DISP: 60").quantity?.value).toBe(60);
    expect(L("NO REFILLS").instruction).toBe("TAKE 1 TABLET BY MOUTH TWICE DAILY");
  });

  it("reads mEq (potassium) as a measured amount and keeps the drug line; keeps 'B-12' in a name", () => {
    const p = parseLabel("POTASSIUM CHLORIDE ER 20 MEQ TAB\nTAKE 20 MEQ BY MOUTH DAILY\nQTY: 30");
    expect(p.drug?.value).toEqual({ name: "POTASSIUM CHLORIDE ER", strength: "20 MEQ" });
    const d = dailyPlan(p);
    expect(d.sentence).toBe("Take 20 mEq, once a day.");
    expect(daysInBottle(p, d)).toBeNull();
    expect(parseLabel("VITAMIN B-12 1000 MCG\nTAKE 1 TABLET BY MOUTH DAILY").drug?.value.name).toBe("VITAMIN B-12");
  });

  it("reads AC and PC after a count as the food rule; QID AC AND HS is four times a day, TID AC HS still disagrees", () => {
    expect(parseLabel("TAKE 1 TAB PO TID AC").food?.value).toBe("before meals");
    expect(parseLabel("TAKE 1 TAB PO BID PC").food?.value).toBe("after meals");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH TID ACCORDING TO PAIN").food).toBeUndefined();
    const q = dailyPlan(parseLabel("TAKE 1 TAB PO QID AC AND HS"));
    expect(q.ok).toBe(true);
    expect(q.slots).toEqual(["morning", "midday", "evening", "bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO TID AC HS")).ok).toBe(false);
  });

  it("liquids: a decimal total reads cleanly, 'SHAKE WELL AND TAKE' is the instruction, and what to mix a powder in is kept", () => {
    expect(dailyPlan(parseLabel("GIVE 1.2 ML BY MOUTH EVERY 8 HOURS")).sentence).toBe("Give 1.2 mL, every 8 hours. That is 3.6 mL a day.");
    const sh = parseLabel("SHAKE WELL AND TAKE 5 ML BY MOUTH 3 TIMES DAILY");
    expect(dailyPlan(sh).ok).toBe(true);
    expect(sh.warnings).toContain("Shake well before use");
    expect(parseLabel("TAKE 1 PACKET MIXED IN 8 OZ OF WATER DAILY").food?.value).toBe("in 8 oz of water");
  });

  it("'Q4H WA' is every 4 hours while awake, refused like the written form", () => {
    expect(dailyPlan(parseLabel("INSTILL 1 GTT OU Q4H WA")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO Q6H W.A.")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO Q6H")).ok).toBe(true);
  });

  it("one slipped letter doesn't drop a food rule or a time: 'WlTH FOOD', 'BEDT1ME', 'HOUR5'", () => {
    const w = parseLabel("TAKE 1 TABLET BY MOUTH DAILY WlTH FOOD");
    expect(w.food?.value).toBe("with food");
    expect(w.fixes).toContain('read "WLTH" as "WITH"');
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH AT BEDT1ME")).sentence).toBe("Take 1 tablet, once a day at bedtime.");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH EVERY 6 HOUR5").fixes).toContain('read "HOUR5" as "HOURS"');
  });

  it("keeps 'with food or milk' whole and more sticker lines in the label's words", () => {
    expect(parseLabel("TAKE 1 TABLET BY MOUTH TWICE DAILY WITH FOOD OR MILK").food?.value).toBe("with food or milk");
    const p = parseLabel("LISINOPRIL 10 MG TAB\nTAKE 1 TABLET BY MOUTH DAILY\nUSE CARE WHEN OPERATING A CAR\nTAKE AT THE SAME TIME EVERY DAY\nCHECK BLOOD SUGAR REGULARLY");
    expect(p.warnings).toEqual(["Use care when operating a car", "Take at the same time every day", "Check blood sugar regularly"]);
    expect(dailyPlan(p).sentence).toBe("Take 1 tablet, once a day.");
  });

  it("'THRICE DAILY' is 3 times a day (was read as once); morning and night is twice, unless the label also says once daily", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH THRICE DAILY")).perDay).toEqual({ min: 3, max: 3 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ONCE IN THE MORNING AND ONCE AT NIGHT")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ONCE DAILY IN THE MORNING AND EVENING")).ok).toBe(false);
  });

  it("a fixed 'every N hours' gives a daily total only for 4, 6, 8, 12 or 24 hours", () => {
    for (const h of [1, 2, 3, 5, 7, 10, 16]) expect(dailyPlan(parseLabel(`TAKE 1 TABLET EVERY ${h} HOURS`)).ok).toBe(false);
    for (const h of [4, 6, 8, 12, 24]) expect(dailyPlan(parseLabel(`TAKE 1 TABLET EVERY ${h} HOURS`)).ok).toBe(true);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET EVERY 3 HOURS AS NEEDED")).ok).toBe(true);
  });

  it("24-hour times, midnight, 'once daily' with two times, and a second amount in mg", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT 0800 AND 2000")).sentence).toBe("Take 1 tablet, 2 times a day, at 8 AM and 8 PM. That is 2 tablets a day.");
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT 8:00 AND 20:00")).perDay).toEqual({ min: 2, max: 2 });
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AT MIDNIGHT")).slots).toEqual(["bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH ONCE DAILY AT 8 AM AND 8 PM")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1 TABLET BY MOUTH DAILY AND 1000 MG AT BEDTIME")).ok).toBe(false);
    expect(dailyPlan(parseLabel("TAKE 1000 MG BY MOUTH DAILY")).sentence).toBe("Take 1000 mg, once a day.");
  });

  it("reads more ways of writing the daily limit, and never drops a 'LIMIT 3 PER DAY'", () => {
    const B = "TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN. ";
    expect(parseLabel(B + "LIMIT 3 PER DAY").maxPerDay?.value).toBe(3);
    expect(parseLabel(B + "NOT MORE THAN 2 DOSES PER DAY").maxPerDay?.value).toBe(2);
    expect(parseLabel(B + "DO NOT TAKE MORE THAN 4 TABLETS IN A DAY").maxPerDay?.value).toBe(4);
    expect(parseLabel(B + "DO NOT EXCEED 6 TABS/24H").maxPerDay?.value).toBe(6);
    expect(parseLabel(B + "LIMIT CAFFEINE").maxPerDay).toBeUndefined();
  });

  it("fraction characters and quarter mixed numbers are the whole amount ('1½' was read as 1, '2 3/4' as 2)", () => {
    expect(parseLabel("TAKE 1½ TABLETS BY MOUTH DAILY").amount?.value).toEqual({ min: 1.5, max: 1.5 });
    expect(parseLabel("TAKE ½ TABLET BY MOUTH DAILY").amount?.value).toEqual({ min: 0.5, max: 0.5 });
    expect(parseLabel("TAKE 1 & 1/2 TABLETS BY MOUTH DAILY").amount?.value).toEqual({ min: 1.5, max: 1.5 });
    expect(parseLabel("TAKE 2 3/4 TABLETS BY MOUTH DAILY").amount?.value).toEqual({ min: 2.75, max: 2.75 });
    expect(dailyPlan(parseLabel("TAKE 1 1/4 TABLETS BY MOUTH DAILY")).sentence).toBe("Take 1 and a quarter tablets, once a day.");
  });

  it("names the feeding tube, a muscle injection and SC/SQ injections as the route", () => {
    expect(parseLabel("GIVE 10 ML VIA G-TUBE TWICE DAILY").route?.value).toBe("through the feeding tube");
    expect(parseLabel("INJECT 1 ML IM ONCE WEEKLY").route?.value).toBe("injected into a muscle");
    expect(parseLabel("INJECT 10 UNITS SQ DAILY").route?.value).toBe("injected under the skin");
    expect(parseLabel("TAKE 1 TABLET BY MOUTH DAILY").route?.value).toBe("by mouth");
  });

  it("'QAM AND QPM' and 'QAM AND QHS' are twice a day (were refused); 'TWICE DAILY QPM' disagrees", () => {
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO QAM AND QPM")).slots).toEqual(["morning", "evening"]);
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO QAM AND QHS")).slots).toEqual(["morning", "bedtime"]);
    expect(dailyPlan(parseLabel("TAKE 1 TAB PO TWICE DAILY QPM")).ok).toBe(false);
  });
});
