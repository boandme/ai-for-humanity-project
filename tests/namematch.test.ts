import { describe, expect, it } from "vitest";
import { nameAgrees } from "@/lib/namematch";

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
