# ClearLabel

**Live site: https://boandme.github.io/clearlabel/**

For older adults, people with low vision or limited reading, and the family who help them with their medicines. Photograph
a prescription label: ClearLabel reads it on the device, shows how many to take at morning, midday, evening and bedtime with
the total per day, and reads it aloud. Text size and high contrast sit at the top of every page. Add each card to My day to
see all your medicines on one printable page.

![Metformin card: take 2 tablets, 2 times a day, that is 4 tablets a day, with the morning and evening compartments filled](docs/screenshots/02-metformin-card.png)

## How it works

- **Reading:** Tesseract's LSTM OCR (tesseract.js) runs in the browser on an upscaled, high-contrast copy of the photo. The
  model files are served by the site itself; the photo is never uploaded. Every word has a confidence score.
- **Understanding:** a tested parser finds the instruction block and extracts amount (halves, quarters, "one and one-half" and ranges), form, route,
  frequency (daily, BID, TID, QID, 2X DAILY, every N hours, every N days, bedtime, a clock time, meals, weekly and named
  weekdays), as-needed use and its daily limit in the usual wordings, duration, food and warnings, which eye or ear,
  keeping the exact label text for each field. Eye and ear abbreviations on drop labels (OU, OD, OS, AU) are read as which eye or ear.
- **Refusing to guess:** if the amount or frequency is missing, the label has more than one step or amount (split doses, a
  first-day dose, a taper, alternating doses), it says how many times a week but not which days, it sets a limit the parser can't read, or a field reads below 75% confidence, it shows the label text
  and asks you to check with your pharmacist instead of drawing a schedule.
- **Drug name:** only the name is sent to NLM RxNorm (to correct misreadings) and MedlinePlus Connect (for an information link).

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # parser, My day and display-setting tests
```

- `lib/sig.ts`: label and sig parser, daily plan; `lib/ocr.ts`: browser OCR with preprocessing and confidence
- `lib/myday.ts`: merges cards by time of day; `lib/settings.ts`: text size and contrast applied before first paint
- `app/api/drug`: NLM RxNorm approximate match + MedlinePlus Connect (free, no key; only the drug name is sent)
- `public/tesseract`, `public/tessdata`: self-hosted OCR worker, WASM core and English model (Apache-2.0)
- `public/samples`: fictional sample labels (`node scripts/make-samples.js`)

Hosted on GitHub Pages: every push to `main` builds the static site, where the API handlers (`route.api.ts`) run in the
browser. On a Node host, `npm run build && npm start` serves the same handlers as API routes. No environment variables.

## Sources

Davis TC et al., Literacy and misunderstanding prescription drug labels, Ann Intern Med 2006 (the gap between saying an
instruction and counting it out). Tesseract OCR and tesseract.js (Apache-2.0). U.S. National Library of Medicine RxNorm and
MedlinePlus Connect.

## Limits

English labels in US pharmacy style; curved bottles, glare and very small print reduce accuracy. Tapers, sliding scales and
complex regimens are shown as text, not schedules. Educational prototype, not clinically validated, and not a replacement for
a pharmacist.
