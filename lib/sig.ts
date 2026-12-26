/**
 * Parse the free-text instructions ("sig") and key fields from a US prescription container label.
 * Only restructures what the label says; it never adds or infers dosing that isn't written.
 */

export type Slot = "morning" | "midday" | "evening" | "bedtime";

export interface Field<T> {
  value: T;
  /** text on the label this came from */
  source: string;
  /** 0..1 parser certainty */
  certainty: number;
}

export interface ParsedLabel {
  instruction: string | null;
  verb?: Field<string>;
  amount?: Field<{ min: number; max: number }>;
  form?: Field<string>;
  route?: Field<string>;
  frequency?: Field<{ perDay: number | null; perWeek?: number; everyHours?: number; everyHoursMax?: number; everyOtherDay?: boolean; label: string }>;
  /** the label gives more than one amount or schedule (split doses, a loading dose, a taper): never folded into one plan */
  multiStep?: Field<string>;
  slots?: Field<Slot[]>;
  asNeeded?: Field<{ reason?: string }>;
  maxPerDay?: Field<number>;
  /** what the limit counts, as the label words it: "tablets", "doses" */
  maxUnit?: string;
  /** the label sets a limit that couldn't be read: never shown as if there were none */
  maxUnread?: string;
  /** "1-2 TIMES DAILY": fine as needed (up to the larger), refused on a schedule */
  freqRange?: string;
  /** "TWICE DAILY AT BEDTIME": a count and times of day that disagree; the card refuses */
  timeConflict?: string;
  duration?: Field<string>;
  /** "STARTING TOMORROW", "BEGIN ON MONDAY": when the first dose is, in the label's words ("tomorrow", "on Monday") */
  start?: Field<string>;
  food?: Field<string>;
  drug?: Field<{ name: string; strength?: string }>;
  quantity?: Field<number>;
  refills?: Field<number>;
  warnings: string[];
  fixes: string[];
}

const WORD_NUM: Record<string, number> = {
  ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, TWELVE: 12, HALF: 0.5, "ONE-HALF": 0.5, "ONE HALF": 0.5, "ONE-QUARTER": 0.25, "ONE QUARTER": 0.25, QUARTER: 0.25, "THREE-QUARTERS": 0.75, "THREE QUARTERS": 0.75,
};

const FORMS: [RegExp, string][] = [
  [/TABLETS?|TABS?\b/, "tablet"],
  [/CAPSULES?|CAPS?\b/, "capsule"],
  [/PUFFS?|INHALATIONS?/, "puff"],
  [/DROPPERFULS?|DROPPERS?\b/, "dropperful"],
  [/DROPS?|GTTS?\b/, "drop"],
  [/TEASPOONS?(FULS?)?|TSPS?\b/, "teaspoon"],
  [/TABLESPOONS?(FULS?)?|TBSPS?\b/, "tablespoon"],
  [/\bMLS?\b|MILLILITERS?|\bCCS?\b/, "mL"],
  [/\bMG\b|MILLIGRAMS?/, "mg"],
  [/\bMCG\b|MICROGRAMS?/, "mcg"],
  [/\bMEQ\b|MILLIEQUIVALENTS?/, "mEq"],
  [/\bGRAMS?\b|(?<=\d ?)G\b/, "g"],
  [/SOFTGELS?|SOFT ?GELS?/, "softgel"],
  [/CAPLETS?/, "caplet"],
  [/CAPFULS?/, "capful"],
  [/TROCHES?/, "troche"],
  [/SUPPOSITOR(Y|IES)/, "suppository"],
  [/PACKETS?|SACHETS?/, "packet"],
  [/LOZENGES?/, "lozenge"],
  [/PATCH(ES)?/, "patch"],
  [/SPRAYS?/, "spray"],
  [/UNITS?\b/, "unit"],
  [/APPLICATIONS?|APPLICATORFULS?/, "application"],
];

const ROUTES: [RegExp, string][] = [
  [/BY MOUTH|ORALLY|\bPO\b/, "by mouth"],
  [/UNDER (THE )?TONGUE|SUBLINGUAL(LY)?/, "under the tongue"],
  [/\bIN(?:TO)? (THE )?(AFFECTED |EACH |BOTH |LEFT |RIGHT )?EYES?\b/, "in the eye"],
  [/\bIN(?:TO)? (THE )?(AFFECTED |EACH |BOTH |LEFT |RIGHT )?EARS?\b/, "in the ear"],
  [/IN(TO)? EACH NOSTRIL|NASALLY|INTRANASAL/, "in the nose"],
  [/BY INHALATION|INHALED|INHALE/, "inhaled"],
  [/TOPICALLY|TO (THE )?(AFFECTED )?(AREA|SKIN)|ON THE SKIN/, "on the skin"],
  [/SUBCUTANEOUS(LY)?|UNDER THE SKIN|(?<=\bINJECT\b[^.;]*)\b(?:SUBQ|SUB-Q|SQ|SC)\b/, "injected under the skin"],
  [/INTRAMUSCULAR(?:LY)?|(?<=\bINJECT\b[^.;]*)\bIM\b/, "injected into a muscle"],
  [/\b(?:VIA|PER|BY|THROUGH)(?: THE)? (?:G-?|J-?|PEG |FEEDING |NG )?TUBE\b/, "through the feeding tube"],
  [/RECTALLY/, "rectally"],
  [/VAGINALLY/, "vaginally"],
];

/** Common OCR confusions in label text. Returns corrected text and a list of what was changed. */
export function cleanOcr(text: string): { text: string; fixes: string[] } {
  const fixes: string[] = [];
  let t = text.toUpperCase().replace(/[“”]/g, '"').replace(/[’‘]/g, "'");
  // fraction characters and "1 & 1/2" are a mixed number ("1½ TABLETS" is one and a half, never 1)
  t = t.replace(/(\d)?\s*([½¼¾])/g, (_m, d: string | undefined, f: string) => `${d ? d + " " : " "}${f === "½" ? "1/2" : f === "¼" ? "1/4" : "3/4"}`)
    .replace(/\b(\d+)\s*(?:&|AND)\s*(1\/2|1\/4|3\/4)\b/g, "$1 $2");
  // "TAKE l TABLET" / "TAKE I TABLET" -> 1 ; "TAKE O.5" -> 0.5 ; letter O in numbers
  t = t.replace(/\b(TAKE|USE|INHALE|INSTILL|APPLY|CHEW|PLACE|INSERT)\s+([LI|])\s+(?=[A-Z])/g, (m, v) => {
    fixes.push(`read "${m.trim()}" as "${v} 1"`);
    return `${v} 1 `;
  });
  t = t.replace(/\b(TAKE|USE|GIVE|INHALE|INSTILL|APPLY|CHEW|INSERT|INJECT)(\d)/g, "$1 $2");
  // thousands written with a comma ("1,000 MG") are one number, never 1
  t = t.replace(/\b(\d{1,3}),(\d{3})\b(?!,\d)/g, "$1$2");
  // a number written without its leading zero (".5 ML", ".25 MG") is 0.5, never 5
  t = t.replace(/(^|[\s(])\.(\d+)\b/gm, (m, pre, d) => {
    fixes.push(`read ".${d}" as "0.${d}"`);
    return `${pre}0.${d}`;
  });
  t = t.replace(/\b(\d+)O\b/g, (m, d) => {
    fixes.push(`read "${m}" as "${d}0"`);
    return `${d}0`;
  });
  // a digit or L inside a dosing word: "TW1CE", "DA1LY", "H0URS", "TABIET"
  const WORD_FIXES: [RegExp, string][] = [
    [/\bTW[1IL|!]CE\b/g, "TWICE"], [/\bDA[1IL|!][1IL|!]Y\b/g, "DAILY"], [/\bH[0O]URS?\b/g, "HOURS"], [/\bM[0O]UTH\b/g, "MOUTH"],
    [/\bTAB[1IL|!]ETS?\b/g, "TABLET"], [/\bT[1IL|!]MES\b/g, "TIMES"], [/\bN[1IL|!]GHT\b/g, "NIGHT"], [/\bM[0O]RN[1IL|!]NG\b/g, "MORNING"],
    // a food rule must not vanish because of one slipped letter ("WLTH FOOD"); "HOUR5", "BEDT1ME", "NEEOED"
    [/\bW[1IL|!]TH\b/g, "WITH"], [/\bH[0O]UR5\b/g, "HOURS"], [/\bBEDT[1IL|!]ME\b/g, "BEDTIME"], [/\bNEE[O0]ED\b/g, "NEEDED"],
  ];
  for (const [re, word] of WORD_FIXES) {
    t = t.replace(re, (m) => {
      const fixed = word === "TABLET" && /S$/.test(m) ? "TABLETS" : word === "HOURS" && !/[S5]$/.test(m) ? "HOUR" : word;
      if (m !== fixed) fixes.push(`read "${m}" as "${fixed}"`);
      return fixed;
    });
  }
  t = t.replace(/[ \t]+/g, " ");
  return { text: t, fixes };
}

function parseAmount(s: string): { min: number; max: number; source: string } | null {
  const num = "(\\d+\\/\\d+|\\d+(?:\\.\\d+)?|ONE-HALF|ONE HALF|HALF|ONE-QUARTER|ONE QUARTER|THREE-QUARTERS|THREE QUARTERS|QUARTER|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN)";
  const toN = (x: string) => {
    if (/^\d+\/\d+$/.test(x)) {
      const [a, b] = x.split("/").map(Number);
      return a / b;
    }
    return WORD_NUM[x] ?? Number(x);
  };
  // "1-1/2 TABLETS" is one and a half (a range would be "1-2"); "A TABLET" is one
  s = s.replace(/\b(\d+)-(1\/2|1\/4|3\/4)\b/g, (_, n: string, f: string) => String(Number(n) + (f === "1/2" ? 0.5 : f === "1/4" ? 0.25 : 0.75)));
  s = s.replace(/^\s*AN? (?=(?:TABLETS?|TABS?|CAPSULES?|CAPS?|PUFFS?|DROPS?|SUPPOSITORY|PATCH|PACKET|LOZENGE|SPRAY)\b)/, "1 ");
  // mixed numbers: "ONE AND ONE-HALF", "1 AND A HALF", "1 1/2" are 1.5, never 1
  s = s.replace(/\b(\d+|ONE|TWO|THREE|FOUR) (?:AND (?:ONE[- ]HALF|A HALF|1\/2)|1\/2)\b/g, (_, n: string) => String((WORD_NUM[n] ?? Number(n)) + 0.5));
  // "1 1/4", "2 3/4", "1 AND A QUARTER" likewise (were read as the whole number alone)
  s = s.replace(/\b(\d+|ONE|TWO|THREE|FOUR) (?:AND (?:A QUARTER|ONE[- ]QUARTER|1\/4)|1\/4)\b/g, (_, n: string) => String((WORD_NUM[n] ?? Number(n)) + 0.25));
  s = s.replace(/\b(\d+|ONE|TWO|THREE|FOUR) (?:AND (?:THREE[- ]QUARTERS|3\/4)|3\/4)\b/g, (_, n: string) => String((WORD_NUM[n] ?? Number(n)) + 0.75));
  s = s.replace(/\bONE[- ]HALF\b/g, "1/2");
  // the amount is the first number after the verb; a range counts only if it starts there
  // (in "1 tablet every 4 to 6 hours" the range is the hours, not the dose)
  const single = new RegExp(`\\b${num}\\b(?:\\s*\\(\\s*\\d+\\s*\\))?`).exec(s);
  if (!single) return null;
  const range = new RegExp(`^${num}\\s*(?:\\(\\s*\\d+\\s*\\)\\s*)?(?:TO|-|OR)\\s*${num}\\b`).exec(s.slice(single.index));
  if (range && toN(range[1]) <= toN(range[2])) return { min: toN(range[1]), max: toN(range[2]), source: range[0] };
  return { min: toN(single[1]), max: toN(single[1]), source: single[0] };
  return null;
}

const SLOT_ORDER: Slot[] = ["morning", "midday", "evening", "bedtime"];
const SLOTS_BY_COUNT: Record<number, Slot[]> = {
  1: ["morning"],
  2: ["morning", "evening"],
  3: ["morning", "midday", "evening"],
  4: ["morning", "midday", "evening", "bedtime"],
};

export function parseInstruction(instr: string): Omit<ParsedLabel, "instruction" | "drug" | "quantity" | "refills" | "warnings" | "fixes"> {
  // eye and ear abbreviations on drop labels (OU both eyes, OD right, OS left; AU, AD, AS for ears) and "nares";
  // only next to drops, because OD can mean "once daily" elsewhere and AS is an English word
  // OCR and typing slips: "TWICE-DAILY", "TAKE1 TABLET", "EVERY8 HOURS"
  instr = instr.replace(/\b(TWICE|ONCE|THREE TIMES|FOUR TIMES|TIMES)-(DAILY|A DAY)\b/g, "$1 $2").replace(/\b(TAKE|USE|GIVE|INHALE|INSTILL|APPLY|EVERY|CHEW|INSERT|INJECT)(\d)/g, "$1 $2");
  // a number glued to its unit ("2.5MG", "10CC", "1TAB") reads like one with a space
  instr = instr.replace(/\b(\d+(?:\.\d+)?)(MG|MCG|MEQ|MLS?|CCS?|G|UNITS?|TABS?|TABLETS?|CAPS?|CAPSULES?|PUFFS?|DROPS?|TSP|TBSP)\b/g, "$1 $2");
  // "Q4H WA" is "every 4 hours while awake", which depends on someone's waking hours
  // 24-hour clock times ("AT 0800 AND 2000", "8:00 AND 20:00") read as AM and PM, so the second dose isn't lost;
  // only a time after AT, AND, & or a comma, never a strength ("1000 MG")
  {
    const T = /(?<=\b(?:AT|AND)\s+|&\s*|,\s*)([01]?\d|2[0-4])(:?)([0-5]\d)(?:\s?(?:HOURS|HRS|H)\b)?(?!\s?(?:AM|PM|A\.M|P\.M|MG|MCG|MEQ|ML|G\b|UNITS?|TABS?|TABLETS?|CAPS?|%|\d))/g;
    const toks = [...instr.matchAll(T)];
    const is24 = toks.some((m) => (m[2] === "" && m[1].length === 2) || Number(m[1]) >= 13 || (m[1].length === 2 && m[1].startsWith("0")));
    if (is24) instr = instr.replace(T, (_m, h: string, _c, mm: string) => {
      const H = Number(h) % 24;
      return `${H % 12 === 0 ? 12 : H % 12}${mm !== "00" ? ":" + mm : ""} ${H < 12 ? "AM" : "PM"}`;
    });
  }
  instr = instr.replace(/\bAT MIDNIGHT\b/g, "AT 12 AM");
  // "QID AC AND HS" is the usual four: before the three meals and at bedtime ("TID AC HS" still disagrees)
  instr = instr.replace(/\bQID\s+A\.?C\.?(?: AND| &)? (?:Q?HS|AT BEDTIME)\b/g, "BEFORE MEALS AND AT BEDTIME");
  // dotted abbreviations ("B.I.D.", "Q.I.D.", "P.R.N.") read like the plain ones; the last dot stays as punctuation
  instr = instr.replace(/\b([A-Z])\.(?=[A-Z]\.)/g, "$1").replace(/\b([A-Z])\.(?=[A-Z]\.)/g, "$1");
  const drops = /\b(?:DROPS?|GTTS?)\b/.test(instr);
  let s0 = (drops
    ? instr
        .replace(/\bOU\b/g, "IN BOTH EYES").replace(/\bOD\b/g, "IN THE RIGHT EYE").replace(/\bOS\b/g, "IN THE LEFT EYE")
        .replace(/\bAU\b/g, "IN BOTH EARS").replace(/\bAD\b/g, "IN THE RIGHT EAR")
        .replace(/\bAS\b(?=\s+(?:BID|TID|QID|QHS|QD|DAILY|ONCE|TWICE|EVERY|\d))/g, "IN THE LEFT EAR")
    : instr).replace(/\bEACH NARES?\b|\bBOTH NARES\b/g, "EACH NOSTRIL").replace(/\b(?:INTO|IN) (?:THE )?(?:AFFECTED )?EAR\(S\)/g, "IN THE AFFECTED EAR");
  // weekday abbreviations in a list ("ON MON, WED, FRI"); only when two or more appear, since SUN alone can be sunlight
  const DAYS: Record<string, string> = { MON: "MONDAY", TUE: "TUESDAY", TUES: "TUESDAY", WED: "WEDNESDAY", THU: "THURSDAY", THUR: "THURSDAY", THURS: "THURSDAY", FRI: "FRIDAY", SAT: "SATURDAY", SUN: "SUNDAY" };
  const dayRe = /\b(MON|TUES?|WED|THU(?:RS?)?|FRI|SAT|SUN)\b(?!-)/g;
  if ((s0.match(dayRe) ?? []).length >= 2) s0 = s0.replace(dayRe, (d) => DAYS[d]);
  // a warning clause inside the instruction ("DO NOT TAKE AT BEDTIME", "CALL YOUR DOCTOR IF NEEDED") says what not to do:
  // it never sets the schedule, the slot or the food rule. Limits are read from the full text (sFull).
  const sFull = s0;
  const s = s0.replace(/\b(?:DO NOT|DON'T|NEVER|AVOID|CALL (?:YOUR|THE|A)|CONTACT YOUR|NOTIFY|TELL YOUR|SEE YOUR|IF YOU (?:MISS|FORGET|HAVE QUESTIONS)|STOP TAKING|SEEK)\b(?! (?:EXCEED|TAKE MORE THAN|USE MORE THAN|GIVE MORE THAN)\b)[^.,;]*/g, " ");
  const out: ReturnType<typeof parseInstruction> = {};
  const verb = /\b(TAKE|INHALE|INSTILL|APPLY|USE|CHEW|DISSOLVE|PLACE|INSERT|INJECT|SPRAY|SWISH AND (?:SPIT|SWALLOW)|SWISH|DRINK|GIVE|PUT)\b/.exec(s);
  if (verb) out.verb = { value: verb[1].toLowerCase(), source: verb[0], certainty: 1 };
  const afterVerb = verb ? s.slice(verb.index + verb[0].length) : s;
  const amt = parseAmount(afterVerb.slice(0, 40));
  if (amt) out.amount = { value: { min: amt.min, max: amt.max }, source: amt.source, certainty: 1 };
  // the form is the one written first after the verb: "500 MG (1 TABLET)" is 500 mg, "1 TABLET (500 MG)" is 1 tablet
  let firstAt = Infinity;
  for (const [re, name] of FORMS) {
    const m = re.exec(afterVerb);
    if (m && m.index < firstAt) {
      firstAt = m.index;
      out.form = { value: name, source: m[0], certainty: 1 };
    }
  }
  for (const [re, name] of ROUTES) {
    const m = re.exec(s);
    if (m) {
      out.route = { value: name, source: m[0], certainty: 1 };
      break;
    }
  }
  // frequency
  const freqRules: [RegExp, (m: RegExpExecArray) => NonNullable<ParsedLabel["frequency"]>["value"], Slot[] | null][] = [
    [/EVERY OTHER NIGHT\b|(?:EVERY OTHER DAY|\bQOD\b) (?:AT BEDTIME|AT NIGHT|\bQ?HS\b)/, () => ({ perDay: null, everyOtherDay: true, label: "every other day at bedtime" }), ["bedtime"]],
    [/EVERY OTHER DAY|\bQOD\b/, () => ({ perDay: null, everyOtherDay: true, label: "every other day" }), ["morning"]],
    // named weekdays: "EVERY MONDAY AND THURSDAY" is twice a week, never once (unless the label says "except")
    [/(?:\bON |EVERY )(?:MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)S?\b(?:,? (?:AND )?(?:MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)S?\b)+/, (m) => {
      const days = [...new Set(m[0].match(/MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY/g)!)].map((d) => d.charAt(0) + d.slice(1).toLowerCase());
      const list = days.length > 2 ? `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}` : days.join(" and ");
      return { perDay: null, perWeek: days.length, label: `${days.length === 2 ? "twice" : `${days.length} times`} a week, on ${list}` };
    }, ["morning"]],
    [/ONCE (A|EVERY|PER) WEEK|\bWEEKLY\b|ONE TIME (A|PER|EACH) WEEK|EVERY (MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)/, () => {
      const day = /(?:ON |EVERY )(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)S?\b/.exec(s);
      return { perDay: null, perWeek: 1, label: day ? `once a week, on ${day[1].charAt(0)}${day[1].slice(1).toLowerCase()}` : "once a week" };
    }, ["morning"]],
    [/EVERY ([2-9]|TWO|THREE|FOUR|FIVE|SIX|SEVEN) DAYS\b/, (m) => {
      const n = WORD_NUM[m[1]] ?? Number(m[1]);
      return { perDay: null, label: `every ${n} days` };
    }, null],
    [/EVERY (\d+|TWO|THREE|FOUR|FIVE|SIX|EIGHT|TWELVE) ?(?:(?:TO|-|OR) ?(\d+|THREE|FOUR|FIVE|SIX|EIGHT|TWELVE) ?)?(?:HOURS?|HRS?)\b|\bQ ?(\d+)(?:-(\d+))? ?(?:H|HRS?|HOURS?)\b/, (m) => {
      const n = (x: string) => WORD_NUM[x] ?? Number(x);
      const h = n(m[1] ?? m[3]);
      const hMax = m[2] ?? m[4] ? n(m[2] ?? m[4]) : undefined;
      // more than a day apart: no daily total (24/72 would round to 0 tablets a day)
      if (h > 24) return { perDay: null, everyHours: h, label: h % 24 === 0 ? `every ${h} hours (every ${h / 24} days)` : `every ${h} hours` };
      return hMax && hMax > h
        ? { perDay: Math.floor(24 / h), everyHours: h, everyHoursMax: hMax, label: `every ${h} to ${hMax} hours` }
        : { perDay: Math.floor(24 / h), everyHours: h, label: `every ${h} hours` };
    }, null],
    [/\b([1-6]) ?X ?(?:DAILY|A DAY|PER DAY|\/ ?DAY|EACH DAY)\b/, (m) => {
      const n = Number(m[1]);
      return { perDay: n, label: n === 1 ? "once a day" : `${n} times a day` };
    }, null],
    [/FOUR TIMES (A |PER |EACH )?DAY|FOUR TIMES DAILY|\bQID\b|4 TIMES (A |PER )?DAY|4 TIMES DAILY/, () => ({ perDay: 4, label: "4 times a day" }), null],
    [/THREE TIMES (A |PER |EACH )?DAY|THREE TIMES DAILY|\bTHRICE (?:A |PER |EACH )?(?:DAY|DAILY)\b|\bTID\b|3 TIMES (A |PER )?DAY|3 TIMES DAILY/, () => ({ perDay: 3, label: "3 times a day" }), null],
    [/TWICE (A |PER |EACH )?DAY|TWICE DAILY|TWO TIMES (A |PER |EACH )?DAY|TWO TIMES DAILY|\bBID\b|2 TIMES (A |PER )?DAY|2 TIMES DAILY/, () => ({ perDay: 2, label: "2 times a day" }), null],
    [/BREAKFAST,? LUNCH,? AND (?:DINNER|SUPPER)/, () => ({ perDay: 3, label: "3 times a day, at breakfast, lunch and dinner" }), ["morning", "midday", "evening"]],
    [/BREAKFAST AND (?:DINNER|SUPPER)/, () => ({ perDay: 2, label: "2 times a day, at breakfast and dinner" }), ["morning", "evening"]],
    // "before meals and at bedtime" (AC and HS) is four times a day, never once at bedtime
    [/(BEFORE|WITH|AFTER) (?:EACH |ALL )?MEALS? AND (?:AT )?BEDTIME/, (m) => ({ perDay: 4, label: `4 times a day, ${m[1].toLowerCase()} meals and at bedtime` }), ["morning", "midday", "evening", "bedtime"]],
    [/\b(?:IN (?:THE )?AM AND (?:IN THE )?PM|AM AND PM|QAM AND QPM)\b/, () => ({ perDay: 2, label: "2 times a day, morning and evening" }), ["morning", "evening"]],
    [/(?:EVERY |IN THE |EACH )?MORNING AND (?:ONCE )?(?:EVERY |IN THE |EACH |AT )?(?:EVENING|NIGHT)/, () => ({ perDay: 2, label: "2 times a day, morning and evening" }), ["morning", "evening"]],
    [/(?:EVERY |IN THE |EACH )?MORNING AND (?:AT )?BEDTIME|\bQ ?AM AND Q ?HS\b/, () => ({ perDay: 2, label: "2 times a day, morning and bedtime" }), ["morning", "bedtime"]],
    [/AT BEDTIME|BEFORE BEDTIME|\bQ?HS\b|AT NIGHT|EVERY NIGHT|NIGHTLY/, () => ({ perDay: 1, label: "once a day at bedtime" }), ["bedtime"]],
    [/EVERY MORNING|IN THE MORNING|EACH MORNING|BEFORE BREAKFAST(?! AND| OR)|\bQ ?AM\b|\bEVERY AM\b|\bIN THE AM\b|UPON RISING|ON RISING|\b(?:WITH|AT|AFTER) BREAKFAST\b(?! AND| OR|,)/, () => ({ perDay: 1, label: "once a day in the morning" }), ["morning"]],
    [/\b(?:WITH|AT|BEFORE|AFTER) LUNCH\b(?! AND| OR|,)/, () => ({ perDay: 1, label: "once a day at lunch" }), ["midday"]],
    [/EVERY EVENING|IN THE EVENING|\bQ ?PM\b|\bEVERY PM\b|\b(?:WITH|AT|BEFORE|AFTER) (?:DINNER|SUPPER)\b/, () => ({ perDay: 1, label: "once a day in the evening" }), ["evening"]],
    [/ONCE (A |PER |EACH )?DAY|ONCE DAILY|\bDAILY\b|EVERY DAY|\bQD\b|ONE TIME (A |PER |EACH )?DAY|1 TIME (A |PER )?DAY/, () => ({ perDay: 1, label: "once a day" }), null],
  ];
  // "with breakfast or dinner" leaves the choice open: no meal rule may pick one of them
  const mealChoice = /\b(?:BREAKFAST|LUNCH|DINNER|SUPPER),? OR (?:WITH |AT )?(?:BREAKFAST|LUNCH|DINNER|SUPPER)\b/.test(s);
  for (const [re, f, slots] of freqRules) {
    if (mealChoice && /BREAKFAST|LUNCH|DINNER|SUPPER/.test(re.source) && !/DAILY|TIMES|TWICE/.test(re.source)) continue;
    const m = re.exec(s);
    // a once-a-day word next to an unread count ("TWXCE DAILY", "2 TIMS DAILY") is not once a day: leave it unread so the card refuses
    if (m && re.source.startsWith("ONCE (A |PER |EACH )?DAY") && /\bTW(?!O\b|ELVE\b|ENTY\b)[A-Z0-9]*\b|\b\d+ ?X\b|\bTIM(?!E\b)[A-Z]*\b/.test(s.slice(0, m.index + m[0].length))) break;
    if (m) {
      const v = f(m);
      out.frequency = { value: v, source: m[0], certainty: 1 };
      let sl: Slot[] | null = slots;
      if (!sl && v.perDay) sl = SLOTS_BY_COUNT[v.perDay] ?? null;
      // a stated time of day refines a once-daily slot
      if (v.perDay === 1 && !slots) {
        const clock = /\bAT (\d{1,2})(?::\d\d)? ?(AM|PM|A\.M\.|P\.M\.)/.exec(s);
        const h = clock ? (Number(clock[1]) % 12) + (clock[2].startsWith("P") ? 12 : 0) : null;
        if (/BEDTIME|AT NIGHT/.test(s)) sl = ["bedtime"];
        else if (/EVENING/.test(s)) sl = ["evening"];
        else if (/\bAT NOON\b|\bMIDDAY\b|\b(?:AT|WITH) LUNCH\b/.test(s)) sl = ["midday"];
        else if (h !== null) sl = [h >= 21 || h < 4 ? "bedtime" : h >= 17 ? "evening" : h >= 11 ? "midday" : "morning"];
      }
      if (sl) out.slots = { value: sl, source: m[0], certainty: v.everyHours && v.everyHours < 6 ? 0.6 : 1 };
      break;
    }
  }
  // a count that names only one time of day ("TWICE DAILY AT BEDTIME"), or once a day at two times of day
  // ("ONCE DAILY AT BEDTIME AND IN THE MORNING"), contradicts itself: the card refuses instead of picking one
  {
    const MARKS: [string, RegExp][] = [["at bedtime", /\bAT BEDTIME\b|\bAT NIGHT\b|\bNIGHTLY\b|\bEVERY NIGHT\b|\bQ?HS\b/], ["in the morning", /\bIN THE MORNING\b|\bEVERY MORNING\b|\bQ ?AM\b/], ["in the evening", /\bIN THE EVENING\b|\bEVERY EVENING\b|\bQ ?PM\b/], ["at noon", /\bAT NOON\b/]];
    const named = MARKS.filter(([, re]) => re.test(s)).map(([w]) => w);
    const pd = out.frequency?.value.perDay;
    const paired = /\bAND\b[^.;]*\b(?:BEDTIME|NIGHT|MORNING|EVENING|NOON)\b|\b(?:BREAKFAST|LUNCH|DINNER|SUPPER|MEALS?)\b|\b\d{1,2}(?::\d\d)? ?(?:AM|PM)\b/.test(s);
    if (pd && pd >= 2 && named.length === 1 && !paired) out.timeConflict = `${out.frequency!.value.label}, ${named[0]}`;
    else if (pd === 1 && named.length >= 2 && !/\bOR\b/.test(s)) out.timeConflict = `once a day, ${named.join(" and ")}`;
    // "ONCE DAILY IN THE MORNING AND AT NIGHT": two times of day under a count of one
    else if (pd === 2 && /morning and/.test(out.frequency!.value.label) && /\bONCE (?:A |PER |EACH )?DAY\b|\bONCE DAILY\b|\bQD\b|\b1 TIME (?:A |PER )?(?:DAY|DAILY)\b/.test(s)) out.timeConflict = `once a day, ${out.frequency!.value.label.replace(/^2 times a day, /, "")}`;
  }
  // a range of times a day ("1-2 TIMES DAILY", "ONCE OR TWICE DAILY") is not the larger number: as needed it is "up to",
  // on a schedule the card refuses rather than pick one
  {
    const W: Record<string, number> = { ONE: 1, ONCE: 1, TWO: 2, TWICE: 2, THREE: 3, FOUR: 4 };
    const r = /\b([1-4]|ONE|ONCE|TWO|TWICE|THREE)\s*(?:-|TO|OR)\s*([2-6]|TWO|TWICE|THREE|FOUR)(?: TIMES?)? (?:A |PER |EACH )?(?:DAY|DAILY)\b/.exec(s);
    if (r && out.frequency) {
      const lo = W[r[1]] ?? Number(r[1]), hi = W[r[2]] ?? Number(r[2]);
      if (hi > lo) out.frequency = { ...out.frequency, value: { ...out.frequency.value, label: `${lo} to ${hi} times a day` }, source: r[0] };
      if (hi > lo) out.freqRange = r[0];
    }
  }
  // two or more clock times are that many doses a day ("DAILY AT 9 AM AND 9 PM" is twice, not once); a count that
  // disagrees with the times ("3 TIMES DAILY AT 8 AM AND 8 PM") leaves the frequency unread so the card refuses
  {
    const times = [...new Set([...s.matchAll(/\b(\d{1,2})(?::(\d\d))? ?(AM|PM|A\.M\.|P\.M\.)(?![A-Z])/g)].map((m) => `${Number(m[1])}${m[2] && m[2] !== "00" ? ":" + m[2] : ""} ${m[3].replace(/\./g, "")}`))];
    // times that bound a window ("BETWEEN 8 AM AND 8 PM", "NOT AFTER 6 PM") are not dose times
    const window = /\b(?:BETWEEN|AFTER|BEFORE|UNTIL|FROM|NOT|NO LATER THAN)\b[^.;]*?\b\d{1,2}(?::\d\d)? ?(?:AM|PM|A\.M\.|P\.M\.)(?:[^.;]*?\b\d{1,2}(?::\d\d)? ?(?:AM|PM|A\.M\.|P\.M\.))?/.exec(s);
    if (times.length >= 2 && window) {
      // a window of hours limits when to take it: the card refuses and names it, like any limit it can't apply
      out.maxUnread = window[0];
    } else if (times.length >= 2) {
      const hour = (t: string) => (Number(t.split(/[: ]/)[0]) % 12) + (t.endsWith("PM") ? 12 : 0);
      const slot = (h: number): Slot => (h >= 21 || h < 4 ? "bedtime" : h >= 17 ? "evening" : h >= 11 ? "midday" : "morning");
      const n = times.length;
      const label = `${n === 2 ? "2 times" : `${n} times`} a day, at ${times.slice(0, -1).join(", ")} and ${times[n - 1]}`;
      const pd = out.frequency?.value.perDay;
      // "ONCE DAILY AT 8 AM AND 8 PM" says once: the times and the count disagree (plain "DAILY" does not)
      const saysOnce = /\bONCE (?:A |PER |EACH )?(?:DAY|DAILY)\b|\bQD\b|\b(?:1|ONE) TIME (?:A |PER |EACH )?(?:DAY|DAILY)\b/.test(s);
      if (!out.frequency || (pd === 1 && !saysOnce) || pd === n) {
        out.frequency = { value: { perDay: n, label }, source: times.join(" "), certainty: 1 };
        const sl = [...new Set(times.map((t) => slot(hour(t))))];
        out.slots = { value: SLOT_ORDER.filter((x) => sl.includes(x)), source: times.join(" "), certainty: sl.length === n ? 1 : 0.6 };
      } else {
        delete out.frequency;
        delete out.slots;
      }
    }
    else if (times.length === 1 && !window && out.frequency?.value.perDay === 1 && out.frequency.value.label === "once a day")
      out.frequency = { ...out.frequency, value: { ...out.frequency.value, label: `once a day at ${times[0]}` } };
  }
  // a second amount or a second step ("1 tablet in the morning and 2 at bedtime", "3 on day 1, then 2 daily", a taper)
  const multi = /\bTHEN\b(?! (?:STOP|DISCONTINUE)\b)|\bAND (?:AS|IF|WHEN) NEEDED\b|\b(?:EXTRA|ADDITIONAL|ANOTHER) (?:TABLETS?|CAPSULES?|DOSES?|PUFFS?)\b|\bEXCEPT\b|\bWEEKDAYS\b|\bWEEKENDS?\b|\b(?:MONDAY|MON) ?(?:THROUGH|THRU|TO|-) ?(?:FRIDAY|FRI)\b|\bON DAYS? \d|\bDAY \d+\b(?! HOURS?\b)|\bTAPER|(?<!NOT )\bDECREASE|(?<!NOT )\bINCREASE|(?<!\b(?:\d+|ONE|TWO|THREE|FOUR) )\b(?:AND|PLUS)\s+(?:\d+(?:\/\d+)?|ONE|TWO|THREE|FOUR|HALF)\s+(?:TABLETS?|TABS?|CAPSULES?|CAPS?|PUFFS?|DROPS?|ML|UNITS?|SPRAYS?)\b/.exec(s);
  // named days plus more than one dose a day ("TWICE DAILY ON SATURDAY AND SUNDAY") is not "twice a week"
  const dayCount = out.frequency?.value.perWeek && /(?:TWICE|\b(?:[2-9]|TWO|THREE|FOUR) TIMES) (?:A |PER |EACH )?(?:DAY|DAILY)|\b(?:BID|TID|QID)\b|EVERY \d+ (?:HOURS?|HRS?)/.exec(s);
  if (dayCount && !multi) out.multiStep = { value: `${dayCount[0].toLowerCase()} on ${out.frequency!.value.label.replace(/^.*?, on /, "")}`, source: "DAYCOUNT", certainty: 1 };
  if (multi) out.multiStep = { value: multi[0].toLowerCase(), source: multi[0], certainty: 1 };
  else {
    // a second dose amount later in the instruction ("ALTERNATING WITH 2 TABLETS", "DAILY, 2 TABLETS ON SUNDAY") is a second step;
    // limits ("MAX 6 TABLETS", "NOT TO EXCEED 4 TABLETS"), quantities and amounts in brackets are not
    const AMT = /\b(?:\d+(?:\.\d+)?|\d+\/\d+|ONE|TWO|THREE|FOUR|HALF)\s+(?:TABLETS?|TABS?|CAPSULES?|CAPS?|PUFFS?|DROPS?|ML|MG|MCG|MEQ|G|GRAMS?|UNITS?|SPRAYS?|TEASPOONS?|TSP)\b/g;
    const hits = [...s.matchAll(AMT)].filter((m) => {
      const before = s.slice(Math.max(0, m.index! - 30), m.index!);
      return !/(MAX(?:IMUM)?|EXCEED|MORE THAN|UP TO|LIMIT|QTY|QUANTITY|DISPENSE|#)[^.;]*$/.test(before) && !/\([^)]*$/.test(before) && !/^\s*(?:IN|PER|A|EVERY)\s+(?:24|DAY)/.test(s.slice(m.index! + m[0].length));
    });
    const alt = /\bALTERNAT(?:E|ING)\b/.exec(s);
    if (alt) out.multiStep = { value: alt[0].toLowerCase(), source: alt[0], certainty: 1 };
    else if (hits.length > 1) out.multiStep = { value: hits[1][0].toLowerCase(), source: hits[1][0], certainty: 1 };
  }
  // "as needed" inside a warning or sticker ("CALL YOUR DOCTOR IF NEEDED", "DO NOT TAKE IF PAIN PERSISTS") is not the schedule
  const sP = s;
  const prn = /\b(AS NEEDED|IF NEEDED|WHEN NEEDED|\bPRN\b)(?:\s+(?:FOR|TO)\s+([A-Z ]+?))?(?=[.,;]|\s*\(|\s+(?:DO NOT|NOT TO|MAX|UP TO|$)|$)/.exec(sP);
  // the reason stops where the next instruction or warning starts ("for pain may cause drowsiness")
  const reason = prn?.[2]?.split(/\s+(?:MAY|DO|AVOID|TAKE|WITH|SHAKE|KEEP|REFRIGERATE|NOT|CAUTION)\b/)[0].trim().toLowerCase();
  if (prn) out.asNeeded = { value: { reason }, source: prn[0], certainty: 1 };
  else {
    // "PRN NAUSEA", or "as needed" followed by more label text: still as needed, never a fixed schedule
    const prnShort = /\bPRN\b(?:\s+(?:FOR\s+)?([A-Z]+))?/.exec(sP);
    const loose = /\b(AS NEEDED|IF NEEDED|WHEN NEEDED|AS REQUIRED|IF REQUIRED|WHEN REQUIRED)\b/.exec(sP);
    // "IF PAIN", "IF NAUSEA": only when the symptom is there, never a fixed schedule
    const ifSymptom = /\bIF (?:THERE IS |YOU HAVE )?(PAIN|NAUSEA|NAUSEOUS|ITCHING|HEADACHE|WHEEZING|ANXIOUS|ANXIETY|COUGH|DIZZY|SHORT OF BREATH|UNABLE TO SLEEP)\b/.exec(sP);
    if (prnShort) out.asNeeded = { value: { reason: prnShort[1] && !/^(DO|NOT|MAX|UP)\b/.test(prnShort[1]) ? prnShort[1].toLowerCase() : undefined }, source: prnShort[0], certainty: 1 };
    else if (loose) out.asNeeded = { value: {}, source: loose[0], certainty: 1 };
    else if (ifSymptom) out.asNeeded = { value: { reason: ifSymptom[1].toLowerCase() }, source: ifSymptom[0], certainty: 1 };
  }
  // a daily limit, in the ways labels word it: "DO NOT EXCEED 4 TABLETS IN 24 HOURS", "MAX 6 TABLETS/DAY", "(MAX 6/DAY)",
  // "MAXIMUM 6 TABLETS DAILY", "NOT TO EXCEED 6 IN 24 HRS", "DO NOT TAKE MORE THAN 6", "MAX DAILY DOSE 6 TABLETS"
  const LIM = "(?:DO NOT EXCEED|NOT TO EXCEED|DO NOT TAKE MORE THAN|DO NOT USE MORE THAN|NO MORE THAN|NOT MORE THAN|MAXIMUM(?: OF)?|MAX(?: OF)?:?|LIMIT(?: OF)?:?|UP TO)";
  const UNIT = "(TABLETS?|TABS?|CAPSULES?|CAPS?|DOSES?|TIMES|PUFFS?|SPRAYS?|DROPS?|PATCH(?:ES)?|ML|MG|LOZENGES?|PACKETS?)?";
  const PERIOD = "(?:\\s*(?:IN|PER|EVERY|A|\\/)\\s*(?:A\\s+)?(?:24 ?(?:HOURS?|HRS?|H)|DAY)|\\s+DAILY|\\s+A DAY)";
  const max = new RegExp(`${LIM}\\s+(\\d+)\\s*${UNIT}${PERIOD}`).exec(sFull) ?? new RegExp(`MAX(?:IMUM)? DAILY DOSE:?\\s+(\\d+)\\s*${UNIT}`).exec(sFull);
  if (max) {
    out.maxPerDay = { value: Number(max[1]), source: max[0], certainty: 1 };
    const u = max[2];
    if (u) out.maxUnit = /^TIMES|^DOSE/.test(u) ? "doses" : /^TAB/.test(u) ? "tablets" : /^CAP/.test(u) ? "capsules" : /^ML/.test(u) ? "mL" : /^MG/.test(u) ? "mg" : /^MEQ/.test(u) ? "mEq" : /^PATCH/.test(u) ? "patches" : u.toLowerCase().replace(/s?$/, "s");
  } else {
    const lim = /\b(?:MAX(?:IMUM)?|EXCEED|NO MORE THAN|MORE THAN|UP TO|LIMIT(?=\s+(?:OF\s+)?\d))\b[^.;)]*/.exec(sFull);
    if (lim && !/EXCEED (?:THE )?(?:RECOMMENDED|PRESCRIBED) DOSE/.test(lim[0])) out.maxUnread = lim[0].trim();
  }
  // every duration on the line is kept ("for 7 days. Take until all gone" is both)
  const durs = [...s.matchAll(/FOR (\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|FOURTEEN) (DAYS?|WEEKS?|MONTHS?)|\bX ?(\d+) ?(DAYS?|WEEKS?|MONTHS?|D\b|WK\b)|UNTIL (ALL )?(GONE|FINISHED)/g)];
  if (durs.length) {
    const said = (dur: RegExpMatchArray) => (dur[3] ? `for ${dur[3]} ${dur[4] === "D" ? (dur[3] === "1" ? "day" : "days") : dur[4] === "WK" ? (dur[3] === "1" ? "week" : "weeks") : dur[4].toLowerCase()}` : dur[0].toLowerCase());
    out.duration = { value: [...new Set(durs.map(said))].join(", "), source: durs.map((d) => d[0]).join(" "), certainty: 1 };
  }
  // when to start: a card that says only "once a day" would have someone take the first dose today
  const DAY = "MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY";
  const st = new RegExp(`\\b(?:START(?:ING)?|BEGIN(?:NING)?)(?: ON)? (TOMORROW|TODAY|${DAY}|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)\\b`).exec(s);
  if (st) {
    const w = st[1];
    out.start = { value: /^(TOMORROW|TODAY)$/.test(w) ? w.toLowerCase() : `on ${/\d/.test(w) ? w : w[0] + w.slice(1).toLowerCase()}`, source: st[0], certainty: 1 };
  }
  // "1 HOUR BEFORE OR 2 HOURS AFTER MEALS" is an empty-stomach rule, never just "after meals"; every food or water rule
  // on the line is kept, in order ("on an empty stomach, 30-60 minutes before breakfast")
  const T = "(?:\\d+(?: ?(?:-|TO) ?\\d+)?|ONE|TWO|THIRTY) (?:MINUTES?|MINS?|HOURS?|HRS?) (?:BEFORE|AFTER)", M = " (?:MEALS?|EATING|FOOD|A MEAL|BREAKFAST|LUNCH|DINNER|SUPPER|THE SAME MEAL(?: EACH DAY)?)";
  const foodRe = new RegExp(`${T}(?:${M})? OR ${T}${M}|${T}${M}|` + /(?:BEFORE|AFTER|WITH) BREAKFAST,? (?:LUNCH,? )?AND (?:DINNER|SUPPER)|WITH (FOOD OR MILK|FOOD|MEALS?|A MEAL|MILK|BREAKFAST|LUNCH|DINNER|SUPPER|A SNACK|SNACKS?(?![A-Z]))|WITH (?:A FULL GLASS|PLENTY) OF WATER|ON AN EMPTY STOMACH|BEFORE (MEALS|BREAKFAST|EATING)|AFTER (MEALS|EATING)|30 MINUTES BEFORE [A-Z ]+/.source, "g");
  const foods = [...s.matchAll(foodRe)].map((m) => m[0]);
  // "TID AC" (before meals) and "BID PC" (after meals) right after a count are the food rule, not a dropped word
  // what to mix a powder in ("MIXED IN 8 OZ OF WATER") goes with the water rules
  const mix = /\b(?:(?:MIXED|DISSOLVED|STIRRED) )?IN (\d+) ?(?:OZ|OUNCES|FL OZ)\.? OF ([A-Z]+(?: OR [A-Z]+)?)/.exec(s);
  if (mix) foods.push(`IN ${mix[1]} OZ OF ${mix[2]}`);
  const acpc = /\b(?:QD|BID|TID|QID|DAILY)\s+([AP])\.?C\b\.?(?![A-Z])/.exec(s);
  if (acpc) foods.push(acpc[1] === "A" ? "BEFORE MEALS" : "AFTER MEALS");
  if (foods.length) {
    const word = (f: string) => f.toLowerCase().replace(/\bmins?\b/g, "minutes").replace(/\bhrs?\b/g, "hours").replace(/\b1 minutes/g, "1 minute").replace(/\b1 hours/g, "1 hour").replace(/(\d) ?- ?(\d)/g, "$1 to $2");
    out.food = { value: [...new Set(foods.map(word))].join(", "), source: foods.join(" "), certainty: 1 };
  }
  return out;
}

const WARNINGS: [RegExp, string][] = [
  [/MAY CAUSE (DROWSINESS|DIZZINESS)/, "May cause drowsiness or dizziness"],
  [/(DO NOT|AVOID) (DRINK(ING)? )?ALCOHOL/, "Avoid alcohol"],
  [/AVOID (PROLONGED )?(EXPOSURE TO )?(SUN|SUNLIGHT)/, "Avoid too much sun"],
  [/FINI?SH ALL|COMPLETE (THE )?(ENTIRE|FULL)/, "Finish all of this medicine"],
  [/SHAKE WELL/, "Shake well before use"],
  [/REFRIGERATE|KEEP (IN )?(THE )?REFRIGERATOR/, "Keep in the refrigerator"],
  [/DO NOT CRUSH|SWALLOW WHOLE/, "Swallow whole, do not crush or chew"],
  [/FOR EXTERNAL USE ONLY/, "For use on the skin only"],
  [/GRAPEFRUIT/, "Avoid grapefruit"],
];

/** Parse the whole OCR text of a label. */
export function parseLabel(raw: string): ParsedLabel {
  const { text, fixes } = cleanOcr(raw);
  // labels and OCR put things before the instruction: "SIG:", "DIRECTIONS:", a bullet or "1)"; and OCR can join the
  // drug line and the instruction into one line, so a dosing verb with an amount mid-line starts a new line
  const lines = text
    .split(/\n+/)
    .flatMap((l) => {
      // only a drug line run into the instruction ("LISINOPRIL 10MG TAB TAKE 1 TABLET..."), never a warning ("DO NOT TAKE 2")
      const m = /\s((?:TAKE|INSTILL|INHALE|APPLY|INSERT|INJECT|CHEW|DISSOLVE|PLACE|USE|GIVE)\s+(?:\d|ONE\b|TWO\b|THREE\b|HALF\b|A\s+TABLET|AN?\s+CAPSULE).*)$/.exec(l);
      return m && /\d\s?(?:MG|MCG|G|ML|MEQ|UNITS?|%)\b[^]*$/.test(l.slice(0, m.index)) && !/\b(?:NOT|NEVER|IF|WHEN|DON'T)\s*$/.test(l.slice(0, m.index)) ? [l.slice(0, m.index), m[1]] : [l];
    })
    .map((l) => l.trim().replace(/^(?:[*•|>\-]+|\d{1,2}[).]|\(\d{1,2}\))\s*/, "").replace(/^(?:SIG|DIRECTIONS(?: FOR USE)?|INSTRUCTIONS|DIR)\s*[:.\-]\s*/, "")
      // "SHAKE WELL AND TAKE 5 ML..." is the instruction; the shake warning is still read from the whole text
      .replace(/^SHAKE WELL(?: BEFORE (?:USE|USING))?(?:,| AND|\.)\s+(?=[A-Z])/, "").trim())
    .filter(Boolean);
  // instruction: from the first line starting with a dosing verb up to the next field-like line
  let instruction: string | null = null;
  const verbRe = /^(TAKE|INHALE|INSTILL|APPLY|USE|CHEW|DISSOLVE|PLACE|INSERT|INJECT|SPRAY|SWISH|DRINK|GIVE|PUT)\b/;
  const fieldRe = /^(QTY|QUANTITY|DISP\b|DISPENSED?\b|REFILLS?|NO REFILLS?|\d+ REFILLS?\b|RF\b|RX|DR\.?|PRESCRIBER|DATE|FILLED|DISCARD|EXP|NDC|MFG|PHARMACIST|USE BEFORE|ORIGINAL)/;
  // stickers also start with verbs ("TAKE WITH FOOD", "USE CAUTION WHEN DRIVING", "USE BEFORE 12/01/2027"):
  // prefer the first verb line that gives an amount right after the verb
  const amountNext = /^(?:SWISH AND (?:SPIT|SWALLOW)|[A-Z]+)\s+(?:\d|ONE\b|TWO\b|THREE\b|FOUR\b|FIVE\b|HALF\b|ONE-HALF\b|A\s+(?:THIN|SMALL|PEA))/;
  const sticker = /^(?:TAKE WITH|USE CAUTION|USE BEFORE|TAKE ON AN EMPTY)/;
  let i0 = lines.findIndex((l) => verbRe.test(l) && amountNext.test(l));
  if (i0 < 0) i0 = lines.findIndex((l) => verbRe.test(l) && !sticker.test(l));
  if (i0 >= 0) {
    const parts = [lines[i0]];
    for (let i = i0 + 1; i < lines.length && parts.length < 4; i++) {
      if (fieldRe.test(lines[i]) || /\b\d+\s?(MG|MCG|G|ML|MEQ|%)\b/.test(lines[i])) break;
      parts.push(lines[i]);
    }
    instruction = parts.join(" ").replace(/\s+/g, " ").trim();
  }
  const out: ParsedLabel = { instruction, warnings: [], fixes, ...(instruction ? parseInstruction(instruction) : {}) };
  // drug + strength: a line with a strength unit, not the instruction
  // combination products write both strengths: "5-325 MG", "10/325 MG", or "10/325" before the form
  const strengthRe = /\b(\d+(?:\.\d+)?(?:\s?[-\/]\s?\d+(?:\.\d+)?)?\s?(?:MG|MCG|G|ML|MEQ|%|UNITS?)(?:\/\s?\d*\s?(?:ML|MG|ACTUATIONS?|ACTUATION|ACT|SPRAY|DOSE|HRS?|HOURS?|H|DAY))?|\d+(?:\.\d+)?\/\d+(?:\.\d+)?(?=\s+(?:TABS?|TABLETS?|CAPS?|CAPSULES?)\b))(?![\w\/])/;
  const drugLine = lines.find((l) => strengthRe.test(l) && !verbRe.test(l) && !fieldRe.test(l));
  if (drugLine) {
    const st = strengthRe.exec(drugLine)!;
    const name = drugLine
      .slice(0, st.index)
      .replace(/^(RX|DRUG|MEDICATION)[:#]?\s*/, "")
      // letters and digits inside a word stay ("VITAMIN D3", "B12", "B-12"); standalone numbers go
      .replace(/[^A-Z0-9\-\/ ]/g, " ")
      .replace(/(?<![A-Z0-9]|[A-Z]-)[0-9][0-9\-\/]*(?![A-Z0-9])/g, " ")
      .replace(/[-\/]\s*$/, "")
      .trim()
      .replace(/\s+/g, " ");
    if (name.length >= 3) out.drug = { value: { name, strength: st[1].replace(/\s+/g, " ") }, source: drugLine, certainty: 0.8 };
  }
  const qty = /\b(?:QTY|QUANTITY|DISP|DISPENSED?)[:.]?\s*(\d+)/.exec(text);
  if (qty) out.quantity = { value: Number(qty[1]), source: qty[0], certainty: 1 };
  // "REFILLS: 2", "RF: 3", "REFILLS LEFT: 0", "2 REFILLS BEFORE 01/01/27", "0 REFILLS REMAINING", "NO REFILLS"
  const ref = /\b(?:REFILLS?|RF)(?: (?:LEFT|REMAINING))?[:.#]?\s*(\d+|NONE|NO)\b/.exec(text) ??
    /\bNO REFILLS?\b/.exec(text) ??
    /(?<!(?:QTY|QUANTITY|DISP|DISPENSED?)[:.]?\s*)\b(\d+) REFILLS?\b(?!\s*[:.#])/.exec(text);
  if (ref) out.refills = { value: ref[1] && /^\d+$/.test(ref[1]) ? Number(ref[1]) : 0, source: ref[0], certainty: 1 };
  for (const [re, w] of WARNINGS) if (re.test(text)) out.warnings.push(w);
  // other warning lines and sentences are kept in the label's own words instead of being dropped
  // ("REMAIN UPRIGHT FOR 30 MINUTES", "DO NOT TAKE WITH OTHER NSAIDS"); limits with a number are read elsewhere
  for (const sent of text.split(/\n+|(?<=[A-Z)])\.\s+/)) {
    const t = sent.trim().replace(/\.$/, "");
    if (!/^(?:DO NOT|DON'T|AVOID|MAY CAUSE|REMAIN|STAY|KEEP|STORE|USE CAUTION|USE CARE|CAUTION|TAKE AT THE SAME TIME|CHECK (?:YOUR )?(?:BLOOD|PULSE|HEART)|CALL YOUR|IMPORTANT|PROTECT FROM|SEE ATTACHED|MAY BE HABIT|REMOVE|ROTATE|WASH HANDS|WAIT|RINSE|ALCOHOL|THIS (?:MEDICINE|MEDICATION|DRUG) MAY|MAY (?:DISCOLOR|MAKE|INCREASE)|NOT FOR|LIMIT|CHEW [A-Z ]*BEFORE SWALLOWING|FOR THE (?:EYES?|EARS?)\b|DISCARD \d+ DAYS)/.test(t)) continue;
    if (WARNINGS.some(([re]) => re.test(t))) continue;
    if (/\d+\s*(?:TABLETS?|TABS?|CAPSULES?|CAPS?|DOSES?|PUFFS?|ML|MG)\b|EXCEED|MORE THAN|KEEP OUT OF (THE )?REACH|KEEP ALL MEDICINE/.test(t)) continue;
    const w = t.charAt(0) + t.slice(1).toLowerCase().replace(/\bnsaids\b/g, "NSAIDs");
    if (t.length >= 8 && t.length <= 90 && !out.warnings.includes(w)) out.warnings.push(w);
  }
  // auxiliary stickers often carry the food instruction ("TAKE WITH FOOD OR MILK")
  if (!out.food) {
    // never from a "DO NOT TAKE WITH FOOD" sticker: that is the opposite rule
    const food = text
      .split(/\n+|(?<=[A-Z)])\.\s+/)
      .map((t) => /WITH (FOOD|MEALS?|A MEAL)( OR MILK)?|ON AN EMPTY STOMACH|WITH (?:A FULL GLASS|PLENTY) OF WATER/.exec(t.replace(/\b(?:DO NOT|DON'T|NEVER|AVOID)\b[^.,;]*/g, " ")))
      .find(Boolean);
    if (food) out.food = { value: food[0].toLowerCase(), source: food[0], certainty: 0.9 };
  }
  return out;
}

export interface Plan {
  ok: boolean;
  reasons: string[];
  perDay?: { min: number; max: number };
  slots?: Slot[];
  sentence?: string;
}

/** units measured out rather than counted: no plural, no "half a" */
export const MEASURED = new Set(["mL", "mg", "mcg", "mEq", "g"]);
const UNIT_PL = (u: string, n: number) => (n <= 1 || MEASURED.has(u) ? u : u === "suppository" ? "suppositories" : `${u}s`);
// totals are sums of decimals ("1.2 mL" 3 times is 3.6, not 3.5999999999999996)
const fmtN = (n0: number, unit?: string, n = Math.round(n0 * 1e4) / 1e4) => (MEASURED.has(unit ?? "") || unit === "unit" ? String(n) : n === 0.5 ? "half a" : n === 0.25 ? "a quarter of a" : n === 0.75 ? "three quarters of a" : n > 1 && n % 1 === 0.5 ? `${Math.floor(n)} and a half` : n > 1 && n % 1 === 0.25 ? `${Math.floor(n)} and a quarter` : n > 1 && n % 1 === 0.75 ? `${Math.floor(n)} and three quarters` : String(n));

/** Turn a parsed label into a daily plan, or explain why it won't (never guesses). */
export function dailyPlan(p: ParsedLabel): Plan {
  const reasons: string[] = [];
  if (!p.instruction) reasons.push("No dosing instruction found on the label.");
  if (!p.amount) reasons.push("The amount per dose wasn't found.");
  if (!p.frequency) reasons.push("How often to take it wasn't found.");
  if (p.multiStep && /^(?:EXCEPT|WEEKDAYS|WEEKENDS?|MON|MONDAY)\b/.test(p.multiStep.source))
    reasons.push(`The label leaves out some days ("${(/^EXCEPT$/.test(p.multiStep.source) ? /EXCEPT[^.,;]*/.exec(p.instruction ?? "")?.[0] ?? "except" : p.multiStep.source).toLowerCase()}"). ClearLabel won't turn that into a daily plan, so go over it with your pharmacist.`);
  else if (p.multiStep?.source === "DAYCOUNT")
    reasons.push(`The label gives a number of times a day and also names days ("${p.multiStep.value}"). ClearLabel won't turn that into a plan, so go over it with your pharmacist.`);
  else if (p.multiStep)
    reasons.push(
      `The label has more than one step or amount ("${p.multiStep.source.toLowerCase()}"). ClearLabel won't fold that into one daily plan, so go over it with your pharmacist.`,
    );
  if (p.frequency?.value.everyHours && !p.asNeeded && /WHILE AWAKE|\bQ ?\d+ ?(?:H|HRS?|HOURS?)\s+W\.?A\.?(?![A-Z])/.test(p.instruction ?? ""))
    reasons.push(`"${p.frequency.value.label} while awake" depends on your waking hours, so ClearLabel won't give a daily total. Ask your pharmacist how many times a day that is for you.`);
  // a fixed "every N hours" gives a daily total only when N fits a day evenly and isn't so short it must mean waking hours:
  // "every 16 hours" is not once a day, "every 5 hours" not 4 a day, "every 1 hour" not 24 tablets
  {
    const h = p.frequency?.value.everyHours;
    if (h && h <= 24 && !p.asNeeded && ![4, 6, 8, 12, 24].includes(h) && !/WHILE AWAKE/.test(p.instruction ?? ""))
      reasons.push(24 % h === 0
        ? `"every ${h} ${h === 1 ? "hour" : "hours"}" is so often that it usually means waking hours only, so ClearLabel won't give a daily total or times. Ask your pharmacist what times to take it.`
        : `"every ${h} hours" doesn't divide a day into equal doses, so ClearLabel won't give a daily total or times. Ask your pharmacist what times to take it.`);
  }
  if (p.frequency?.value.everyHoursMax && !p.asNeeded)
    reasons.push(`The label gives a range of hours between doses (${p.frequency.value.label}) without "as needed". Ask your pharmacist which to use.`);
  // "twice a week" with no days named: which days matters, so ask (a weekly rule must not turn it into once a week)
  if (/\b(?:TWICE|TWO TIMES|THREE TIMES|[2-7] ?(?:TIMES|X)) (?:(?:A |PER |EACH )?WEEK\b|WEEKLY\b)/.test(p.instruction ?? "") && !((p.frequency?.value.perWeek ?? 0) > 1))
    reasons.push("The label says how many times a week but not which days. Ask your pharmacist which days to take it.");
  if (p.timeConflict && !p.asNeeded && !p.multiStep)
    reasons.push(`The label's times of day don't match how often it says ("${p.timeConflict}"). ClearLabel won't pick one, so go over it with your pharmacist.`);
  if (p.freqRange && !p.asNeeded)
    reasons.push(`The label gives a range of times a day ("${p.freqRange.toLowerCase()}"). ClearLabel won't pick one, so ask your pharmacist how many times a day to take it.`);
  if (p.maxUnread)
    reasons.push(`The label sets a limit ClearLabel couldn't read ("${p.maxUnread.toLowerCase()}"). Go over it with your pharmacist rather than rely on this card.`);
  if (reasons.length) return { ok: false, reasons };
  const a = p.amount!.value;
  const f = p.frequency!.value;
  const unit = p.form?.value ?? "dose";
  const fmtLo = (n: number) => (n === 0.5 && !MEASURED.has(unit) ? "½" : n === 0.25 && !MEASURED.has(unit) ? "¼" : fmtN(n, unit));
  // "each eye", "both nostrils": the amount goes in each of two places, so say so and give both totals
  const pair = /(EACH|BOTH) (EYE|EAR|NOSTRIL)S?/.exec(p.route?.source ?? p.instruction ?? "");
  // which eye or ear matters: "into left eye" must not become just "1 drop"
  const side = /\b(LEFT|RIGHT|AFFECTED) (EYE|EAR)\b/.exec(p.route?.source ?? p.instruction ?? "");
  const place = pair ? `in each ${pair[2].toLowerCase()}` : side ? `in the ${side[1].toLowerCase()} ${side[2].toLowerCase()}` : null;
  const doseText = a.min === a.max ? `${fmtN(a.min, unit)} ${UNIT_PL(unit, a.min)}` : `${fmtLo(a.min)} to ${fmtN(a.max, unit)} ${UNIT_PL(unit, a.max)}`;
  if (p.asNeeded) {
    const max = p.maxPerDay ? ` No more than ${p.maxPerDay.value}${p.maxUnit ? ` ${p.maxPerDay.value === 1 && !MEASURED.has(p.maxUnit) ? p.maxUnit.replace(/(es|s)$/, "") : p.maxUnit}` : ""} in 24 hours.` : "";
    return {
      ok: true,
      reasons,
      slots: [],
      sentence: `${cap(p.verb?.value ?? "take")} ${doseText}${place ? ` ${place}` : ""} ${f.label} only when needed${p.asNeeded.value.reason ? ` for ${p.asNeeded.value.reason}` : ""}.${max}`,
    };
  }
  if (f.perDay === null) {
    return { ok: true, reasons, slots: p.slots?.value ?? [], sentence: `${cap(p.verb?.value ?? "take")} ${doseText}${place ? ` ${place}` : ""} ${f.label}.` };
  }
  const perDay = { min: a.min * f.perDay, max: a.max * f.perDay };
  if (pair && place) {
    const verb = cap(p.verb?.value ?? "use");
    const tot = (n: number) => `${fmtN(n, unit)} ${UNIT_PL(unit, n)}`;
    const each = perDay.min === perDay.max ? tot(perDay.min) : `${fmtN(perDay.min, unit)} to ${tot(perDay.max)}`;
    const all = perDay.min === perDay.max ? tot(perDay.min * 2) : `${fmtN(perDay.min * 2, unit)} to ${tot(perDay.max * 2)}`;
    return {
      ok: true,
      reasons,
      perDay,
      slots: p.slots?.value,
      sentence: `${verb} ${doseText} ${place}, ${f.label}. That is ${each} a day ${place}, ${all} in all.`,
    };
  }
  const totalText = perDay.min === perDay.max ? `${fmtN(perDay.min, unit)} ${UNIT_PL(unit, perDay.min)}` : `${fmtN(perDay.min, unit)} to ${fmtN(perDay.max, unit)} ${UNIT_PL(unit, perDay.max)}`;
  return {
    ok: true,
    reasons,
    perDay,
    slots: p.slots?.value,
    sentence: (f.perDay === 1 ? `${cap(p.verb?.value ?? "take")} ${doseText}${place ? ` ${place}` : ""}, ${f.label}.` : `${cap(p.verb?.value ?? "take")} ${doseText}${place ? ` ${place}` : ""}, ${f.label}. That is ${totalText} a day.`) + asDirected(p),
  };
}

/** "OR AS DIRECTED" means the prescriber may change the dose (common for warfarin): say so instead of dropping it. */
const asDirected = (p: ParsedLabel) => (/\bAS DIRECTED\b/.test(p.instruction ?? "") ? ' The label also says "as directed": follow any change your doctor or pharmacist gives you.' : "");

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * How many days the bottle lasts at the label's daily amount, or null when that can't be said honestly: as-needed
 * medicines, dose ranges, and doses in a unit the quantity isn't counted in (a "500 mg" dose against 60 tablets,
 * drops or puffs against a bottle size).
 */
const COUNTED = new Set(["tablet", "capsule", "softgel", "caplet", "suppository", "packet", "lozenge", "troche", "patch", "mL"]);
export function daysInBottle(p: ParsedLabel, plan: Plan): number | null {
  if (!p.quantity || !plan.ok || !plan.perDay || p.asNeeded) return null;
  if (plan.perDay.min !== plan.perDay.max || plan.perDay.max <= 0) return null;
  if (!p.form || !COUNTED.has(p.form.value)) return null;
  const days = Math.floor(p.quantity.value / plan.perDay.max);
  return days >= 1 ? days : null;
}
