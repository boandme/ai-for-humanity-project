import { describe, expect, it } from "vitest";
import { formAgrees, formOf, nameAgrees } from "@/lib/namematch";

describe("RxNorm match agrees with the label", () => {
  it("keeps real matches, with OCR slips and short forms", () => {
    expect(nameAgrees("METFORMIN HCL", "Metformin Hydrochloride")).toBe(true);
    expect(nameAgrees("METF0RMIN HCL", "Metformin Hydrochloride")).toBe(true);
    expect(nameAgrees("LISIN0PRIL", "Lisinopril")).toBe(true);
    expect(nameAgrees("PRIL0SEC", "Prilosec")).toBe(true);
    expect(nameAgrees("METOLAZ", "Metolazone")).toBe(true);
    expect(nameAgrees("WARFARIN", "warfarin")).toBe(true);
    expect(nameAgrees("TRAMAD0L", "tramadol")).toBe(true);
    expect(nameAgrees("OXYCODONE APAP", "acetaminophen / oxycodone")).toBe(true);
    expect(nameAgrees("ALBUTEROL HFA", "120 ACTUAT albuterol 0.09 MG/ACTUAT Metered Dose Inhaler")).toBe(true);
  });
  it("refuses a nearest candidate that is another medicine", () => {
    expect(nameAgrees("ZY TEC", "Aller-Tec")).toBe(false);
    expect(nameAgrees("ZYP EXA", "Exa-cel")).toBe(false);
    expect(nameAgrees("HYDR XYZINE", "ACETAMINOPHEN/ALUMINUM HYDROXIDE/ASPIRIN")).toBe(false);
    expect(nameAgrees("HYDROXYZINE", "hydralazine")).toBe(false);
    expect(nameAgrees("NAPR0XYN SODIUM", "Levothyroxine Sodium")).toBe(false);
  });
});

describe("dose form of the label and the match", () => {
  it("reads the form from a drug line or an RxNorm name and spots another form", () => {
    expect(formOf("POTASSIUM CHLORIDE ER 20 MEQ TAB")).toBe("tablet");
    expect(formOf("OMEPRAZOLE DR 20MG CAP")).toBe("capsule");
    expect(formOf("AMOXICILLIN 250MG/5ML SUSP")).toBe("suspension");
    expect(formOf("LISINOPRIL 10 MG")).toBeNull();
    expect(formOf("Timolol 0.5% Ophthalmic Solution")).toBe("drops");
    expect(formAgrees("tablet", "metformin Extended Release Suspension")).toBe(false);
    expect(formAgrees("tablet", "potassium chloride Extended Release Oral Capsule")).toBe(false);
    expect(formAgrees("tablet", "metformin Extended Release Oral Tablet")).toBe(true);
    expect(formAgrees("tablet", "Metoprolol Tartrate")).toBe(true);
    expect(formAgrees(null, "potassium chloride Extended Release Oral Capsule")).toBe(true);
  });
});
