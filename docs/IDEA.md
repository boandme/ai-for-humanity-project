# ClearLabel: point a phone at a prescription label, get a schedule you can see and hear

Track: Healthcare (with Accessibility).

## Problem
Prescription container labels are dense, small and written in pharmacy shorthand. Davis et al. (Ann Intern Med
2006, PMID 17135578) interviewed 395 primary-care patients: correct understanding of five common labels ranged
from 67.1% to 91.1%, and although 70.7% of patients with low literacy could *read back* "Take two tablets by mouth
twice daily", only **34.7% could demonstrate how many pills to take in a day**. Low and marginal literacy, and taking
five or more medicines, were independently associated with misunderstanding.

People with low vision face the same label in an even smaller font. General "read text aloud" apps read the label but
don't turn it into *what to do today*.

## Who it helps
Patients with low health literacy or low vision, older adults managing several medicines, and caregivers.

## Solution (AI-powered, on-device first)
1. **Read:** photo or camera capture → on-device OCR with Tesseract's LSTM neural network (tesseract.js, runs in the
   browser; the image never leaves the device).
2. **Understand:** a sig parser turns the label's own instruction text into structure: amount per dose, form, route,
   times per day, interval, as-needed, duration, with-food and other auxiliary warnings. Each field has a confidence
   from OCR word scores and parser certainty; uncertain fields are flagged "check this".
3. **Normalise the drug name:** NLM RxNorm approximate-match API (free, no key) corrects OCR misspellings
   ("lisinoprl" → Lisinopril) and links to the patient-friendly MedlinePlus page.
4. **Show and say it:** a large-print, high-contrast card; a pictogram day (morning / midday / evening / bedtime,
   with the right number of pill icons); the total per day stated explicitly ("4 tablets a day"); read aloud with
   the browser's speech synthesis.
5. **Safety:** shows only what the label says, never adds dosing advice; every card says "confirm with your pharmacist".

## Novelty
Existing: talking-label systems that need pharmacy RFID tags, general OCR readers, reminder apps with manual entry.
I found none that turns a photo of a standard label into a structured, pictogram daily schedule with field-level
uncertainty, on the device.

## Ideas considered
1. ClearLabel (chosen)
2. Live medical captioning with jargon explainer for Deaf patients (Whisper in browser)
3. Pose-estimation fall-risk screening (TUG / chair-stand counting)
4. Discharge-instruction simplifier with a small local LLM
5. AAC predictive board for aphasia
6. Cough-sound triage model (dataset licensing heavy)
7. Pill image identification (data heavy)
8. Sign-language fingerspelling tutor

## Scoring (0-10; innovation, technical implementation, functionality, impact, presentation)
| Idea | Innov. | Tech | Function | Impact | Present. | Mean |
|---|---|---|---|---|---|---|
| ClearLabel | 8 | 8 | 9 | 9 | 9 | **8.6** |
| Medical captioning | 7 | 8 | 7 | 8 | 8 | 7.6 |
| Fall-risk pose | 8 | 8 | 6 | 8 | 8 | 7.6 |
| Discharge simplifier | 6 | 7 | 6 | 8 | 7 | 6.8 |

## Critique and refinement
R1 "OCR errors could cause wrong doses." → field-level confidence, highlight the exact source text for every field,
refuse to show a schedule when amount or frequency is uncertain, always "confirm with pharmacist".
R2 "Labels vary by pharmacy." → parser tested on a corpus of common sig phrasings (abbreviations like BID/TID/QID,
"every 8 hours", "as needed", "for 10 days"); unrecognised instructions are shown verbatim, not guessed.
R3 "Is it really AI?" → the OCR is a neural (LSTM) model running on-device; fuzzy drug-name matching uses RxNorm's
approximate-term search; report model, confidence and failure modes transparently.

## Final scope
Next.js + TS + Tailwind. `/` landing, `/read` (camera/upload/sample → OCR → card + schedule + speech), `/how`.
`lib/sig.ts` (tested), `lib/schedule.ts`, API `GET /api/drug?term=` (RxNorm proxy). Fictional sample labels.
