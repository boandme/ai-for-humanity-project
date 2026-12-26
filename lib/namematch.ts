/**
 * Does the RxNorm match spell the same medicine as the label? RxNorm's approximate search always returns its nearest
 * candidate, even for a garbled name ("ZY TEC" comes back as Aller-Tec), and showing that as the medicine's name would
 * rename it. The match is kept only when its first word is close to the label's first word.
 */
const lev = (a: string, b: string) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
// OCR slips inside a word: digits read for the letters they look like
const word = (s: string, ocr: boolean) => {
  const w = (s.toUpperCase().match(/[A-Z0-9]+/) ?? [""])[0];
  return ocr ? w.replace(/0/g, "O").replace(/1/g, "I").replace(/5/g, "S") : w.replace(/[0-9]/g, "");
};

const SALT = new Set(["SODIUM", "POTASSIUM", "CALCIUM", "MAGNESIUM", "HYDROCHLORIDE", "HCL", "SULFATE", "BESYLATE", "TARTRATE", "SUCCINATE", "MALEATE", "CITRATE", "ACETATE", "MESYLATE", "FUMARATE", "PHOSPHATE", "BROMIDE", "CHLORIDE", "PROPIONATE", "TABLET", "TABLETS", "CAPSULE", "CAPSULES", "INHALER", "SOLUTION", "SUSPENSION", "CREAM", "OINTMENT", "ORAL", "EXTENDED", "RELEASE", "DELAYED"]);
const words = (s: string, ocr: boolean) => (s.toUpperCase().match(/[A-Z0-9]+/g) ?? []).map((w) => word(w, ocr)).filter((w) => w.length >= 5 && !SALT.has(w));
const close = (a: string, b: string) => 1 - lev(a, b) / Math.max(a.length, b.length) >= 0.75;

export function nameAgrees(labelName: string, matchName: string): boolean {
  const a = word(labelName, true), b = word(matchName, false);
  if (a.length >= 3 && b.length >= 3 && close(a, b)) return true;
  // a label name cut short ("METOLAZ" for metolazone) counts when it is a close prefix
  if (a.length >= 6 && a.length < b.length && 1 - lev(a, b.slice(0, a.length)) / a.length >= 0.85) return true;
  // otherwise a distinctive word in common, in any order ("OXYCODONE APAP" and "acetaminophen / oxycodone");
  // salts, forms and words under five letters don't count
  const mw = words(matchName, false);
  return words(labelName, true).some((w) => mw.some((m) => close(w, m)));
}

/**
 * Dose forms, so a match for the same medicine in another form isn't shown as the label's medicine: RxNorm's nearest
 * entry for "METFORMIN ER" is an extended-release suspension, and for "POTASSIUM CHLORIDE ER" a capsule, while the
 * bottle holds tablets.
 */
const FORMS: [string, RegExp][] = [
  ["tablet", /\bTAB(?:LET)?S?\b/],
  ["capsule", /\bCAP(?:SULE)?S?\b/],
  ["suspension", /\bSUSP(?:ENSION)?\b/],
  ["solution", /\bSOL(?:N|UTION)\b/],
  ["cream", /\bCREAM\b/],
  ["ointment", /\bOINT(?:MENT)?\b/],
  ["patch", /\bPATCH\b|TRANSDERMAL SYSTEM/],
  ["inhaler", /\bINHALER\b|\bHFA\b|\bINH\b/],
  ["drops", /\bDROPS?\b|OPHTHALMIC SOLUTION|OTIC SOLUTION/],
];
export const FORM_KEYS = FORMS.map(([k]) => k);

/** The dose form a text names ("20 MEQ TAB", "Extended Release Oral Tablet"), or null if it names none. */
export function formOf(text: string): string | null {
  const t = text.toUpperCase();
  // eye and ear solutions are drops, not an oral solution
  if (FORMS[8][1].test(t)) return "drops";
  for (const [k, re] of FORMS) if (re.test(t)) return k;
  return null;
}

/** A match agrees with the label's form when either names no form, or both name the same one. */
export function formAgrees(labelForm: string | null, matchName: string): boolean {
  const m = formOf(matchName);
  return !labelForm || !m || m === labelForm;
}
