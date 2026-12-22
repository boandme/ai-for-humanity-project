// Renders fictional sample prescription labels to PNG (public/samples). Run: node scripts/make-samples.js
const { chromium } = require("playwright");
const path = require("path");
const labels = [
  { key: "lisinopril", drug: "LISINOPRIL 10 MG TABLET", sig: ["TAKE 1 TABLET BY MOUTH", "ONCE DAILY"], qty: 30, refills: 2, aux: "MAY CAUSE DIZZINESS", tilt: 0 },
  { key: "metformin", drug: "METFORMIN HCL 500 MG TABLET", sig: ["TAKE TWO TABLETS BY MOUTH", "TWICE DAILY WITH MEALS"], qty: 120, refills: 5, aux: "TAKE WITH FOOD", tilt: -2 },
  { key: "amoxicillin", drug: "AMOXICILLIN 500 MG CAPSULE", sig: ["TAKE 1 CAPSULE BY MOUTH THREE", "TIMES A DAY FOR 10 DAYS"], qty: 30, refills: 0, aux: "FINISH ALL OF THIS MEDICATION", tilt: 1.5 },
  { key: "ibuprofen", drug: "IBUPROFEN 600 MG TABLET", sig: ["TAKE 1 TABLET BY MOUTH EVERY 6", "HOURS AS NEEDED FOR PAIN. DO NOT", "EXCEED 4 TABLETS IN 24 HOURS"], qty: 20, refills: 0, aux: "TAKE WITH FOOD OR MILK", tilt: 0 },
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 520 }, deviceScaleFactor: 1 });
  for (const l of labels) {
    await p.setContent(`<html><body style="margin:0;background:#d9d4cc;display:flex;align-items:center;justify-content:center;height:520px">
      <div style="transform:rotate(${l.tilt}deg);width:760px;background:#fff;border-radius:10px;padding:22px 30px;font-family:Arial,Helvetica,sans-serif;color:#111;box-shadow:0 6px 18px rgba(0,0,0,.25)">
        <div style="display:flex;justify-content:space-between;font-size:15px;border-bottom:2px solid #111;padding-bottom:6px"><b>SAMPLE PHARMACY</b><span>(555) 010-0000</span></div>
        <div style="display:flex;justify-content:space-between;font-size:14px;margin-top:8px"><span>RX# 0012345</span><span>DR. A. EXAMPLE</span><span>DATE: 12/01/2026</span></div>
        <div style="font-size:17px;margin-top:6px">SAMPLE PATIENT</div>
        <div style="font-size:20px;font-weight:bold;margin-top:10px">${l.drug}</div>
        <div style="font-size:24px;font-weight:bold;margin-top:10px;line-height:1.25">${l.sig.join("<br>")}</div>
        <div style="display:flex;gap:40px;font-size:15px;margin-top:12px"><span>QTY: ${l.qty}</span><span>REFILLS: ${l.refills}</span></div>
        <div style="margin-top:12px;background:#ffd400;padding:6px 10px;font-size:15px;font-weight:bold;display:inline-block">${l.aux}</div>
        <div style="margin-top:10px;font-size:11px;color:#666">FICTIONAL SAMPLE LABEL FOR DEMONSTRATION. NOT A REAL PRESCRIPTION.</div>
      </div></body></html>`);
    await p.screenshot({ path: path.join(__dirname, "..", "public", "samples", `${l.key}.png`) });
  }
  await b.close();
})();
