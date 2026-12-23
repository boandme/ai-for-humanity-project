# ClearLabel

**Live site: https://boandme.github.io/ai-for-humanity-project/**

Photograph a prescription label: on-device OCR (Tesseract LSTM via tesseract.js) reads it, a tested parser turns the instructions
into a structured, large-print, pictogram daily schedule with the total per day, and the browser reads it aloud. Uncertain fields are
flagged, and it refuses to guess.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # sig parser tests
```

- `lib/sig.ts`: label and sig parser, daily plan; `lib/ocr.ts`: browser OCR with preprocessing and confidence
- `app/api/drug`: NLM RxNorm approximate match + MedlinePlus Connect (free, no key; only the drug name is sent)
- `public/tesseract`, `public/tessdata`: self-hosted OCR worker, WASM core and English model (Apache-2.0)
- `public/samples`: fictional sample labels (`node scripts/make-samples.js`)

Hosted on GitHub Pages: every push to `main` builds the static site, where the API handlers (`route.api.ts`) run in the browser. On a Node host, `npm run build && npm start` serves the same handlers as API routes. No environment variables. Educational prototype, not a medical device.
