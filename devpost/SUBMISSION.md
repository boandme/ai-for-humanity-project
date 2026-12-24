# Project name
ClearLabel

# Tagline
Point a phone at a prescription label. On-device AI reads it and turns the instructions into a large-print, pictogram day you can see, count and hear.

# Track
Healthcare (with Accessibility)

# About the project

## Inspiration
A prescription label can be read correctly and still be misunderstood. Davis et al. (Annals of Internal Medicine, 2006) interviewed 395 primary-care patients. Of the patients with low literacy, 70.7% could correctly *say* "Take two tablets by mouth twice daily", but only **34.7% could show how many pills that meant in a day**. Low literacy and taking five or more prescription medicines were each independently linked to misunderstanding labels.

People with low vision face the same tiny print. Phone apps that read text aloud will read the label, but they don't turn "BID" or "every 6 hours as needed" into *what do I take this morning?* I wanted to close the gap between reading a label and knowing what to do with it.

## What it does
- **Take or choose a photo** of a prescription label (or try one of four fictional sample labels).
- **Reads it on the device:** a neural OCR model (Tesseract's LSTM, via tesseract.js) runs in the browser. The photo is never uploaded. Every word gets a confidence score.
- **Understands pharmacy shorthand:**
  - the amount, including halves and ranges ("1 to 2 tablets"), and the form;
  - the route;
  - how often: daily, BID/TID/QID, "every 8 hours", at bedtime, weekly, every other day;
  - "as needed for pain" with its maximum per day;
  - duration ("for 10 days"), food instructions (including those on auxiliary stickers), and warnings such as "may cause dizziness".
- **Shows your day:** a large-print card with morning, midday, evening and bedtime pictures and the right number of pill, capsule, drop or puff icons, plus the **total per day stated plainly**: "Take 2 tablets, 2 times a day. That is 4 tablets a day."
- **Reads it aloud** with the browser's speech synthesis. It also has larger text sizes and a high-contrast mode.
- **Corrects drug-name misreadings** with the NLM RxNorm approximate-match service ("METFORMIN HCL" → Metformin Hydrochloride), and links to the patient-friendly MedlinePlus page. Only the drug name is sent, never the photo or other label text.
- **Refuses to guess.** If the amount or frequency can't be found, it says so and shows the label's own words. Fields the OCR was unsure about are flagged "check with your pharmacist". As-needed medicines get no fixed schedule. You can edit the recognised text and the card updates instantly.
- **My day.** Davis et al. found that taking five or more prescription medicines was itself linked to misunderstanding labels, so each card can be added to one combined page. It lists every medicine under morning, midday, evening and bedtime with its amount and food instruction, keeps as-needed medicines apart with their own limits, reads the whole day aloud, and suggests asking the pharmacist when three or more fall at the same time. It is built only from the labels' own words and stays in the browser.

## How we built it
- **App:** Next.js (App Router, TypeScript) and Tailwind CSS, hosted as a static site on GitHub Pages. One small handler (`/api/drug`) calls the free NLM RxNorm and MedlinePlus Connect services (no keys).
- **AI on the device:** tesseract.js with Tesseract's English LSTM model. I self-hosted the worker, WASM core and model files so nothing depends on a third-party CDN. Before OCR, the image is upscaled and converted to high-contrast greyscale on a canvas, which helps with glossy, coloured labels.
- **Label understanding:** a custom TypeScript parser that finds the instruction block (from a dosing verb such as TAKE or INSTILL up to the next field such as QTY), fixes common OCR confusions ("TAKE l TABLET" → 1, "3O" → 30) and extracts each field, keeping the exact source text so it can be traced and highlighted.
- **Safety logic:** a daily-plan function that only produces a schedule when amount and frequency are both present, and a field-level confidence that combines OCR word scores with the parser's certainty.
- **Accessibility:** large type, three text sizes, high contrast, read-aloud, keyboard operation, labelled controls, and a live region that announces results.
- **Testing:** 24 automated tests (Vitest) covering common phrasings, ranges, as-needed with a maximum, food on stickers, multi-line labels, OCR noise, the "4 tablets a day" example and refusals. The four fictional sample labels were read end to end by the OCR model (word confidence 86–95%).

## Challenges we ran into
- **OCR misreads that matter.** "TAKE l TABLET" (a lowercase L) is a classic OCR error that would leave the dose missing. I added targeted fixes, and every fix is shown on the card so nothing is changed silently.
- **Instructions split across lines.** Labels wrap instructions such as "TAKE 1 CAPSULE BY MOUTH THREE / TIMES A DAY", so the parser joins lines until it reaches the next field.
- **Fractions.** My first version read "1/2 tablet" as 1 tablet because the number pattern matched "1" before "1/2". A test caught it.
- **Stickers.** "TAKE WITH FOOD OR MILK" often sits on a yellow sticker, not in the instruction, so I now look for food instructions across the whole label.
- **High contrast.** My first high-contrast mode left light-grey boxes with white text. I fixed it after checking every screenshot.

## Accomplishments that we're proud of
- It turns a real-looking label photo into a schedule in about a second, entirely on the device.
- It does the thing Davis et al. showed people struggle with most: counting out the day ("That is 4 tablets a day").
- It is designed to fail safely: no guessing, visible uncertainty, and an editable source text.
- Privacy by design: no account, no upload, and only the drug name sent to a public NLM service.

## What I learned
- How OCR models behave on real-world text (font, glare, coloured backgrounds), and why preprocessing matters.
- How varied pharmacy instruction language is, and how much clarity comes from a small, well-tested grammar plus an honest "I don't know".
- Accessibility details: text-size scaling, contrast, screen-reader announcements and speech rate.

## What's next
- Test with patients, pharmacists and low-vision users to see whether the pictogram day improves dosing accuracy, compared with the label alone.
- Spanish and other languages: both the OCR model and the plain-language output.
- Reminders, and a printable version of My day to stick on the fridge.
- Better handling of curved bottles (glare detection, guidance to rotate), and of tapers and sliding scales, which are currently shown as text only.

## Responsible AI
- ClearLabel is an educational prototype, not a clinically validated product or medical device, and it says so on every card.
- It only restructures what the label already says. It never adds dosing or medical advice.
- OCR runs on the device. The photo is never uploaded, and only the drug-name line goes to the public NLM RxNorm and MedlinePlus services.
- Uncertainty is visible: low-confidence fields are flagged, missing information blocks the schedule, and the original text is always shown.
- The sample labels are fictional and marked as such.

# Credits and references
1. Davis TC, Wolf MS, Bass PF, Thompson JA, Tilson HH, Neuberger M, Parker RM. Literacy and misunderstanding prescription drug labels. Ann Intern Med. 2006. PMID 17135578.
2. Tesseract OCR (Apache-2.0) and tesseract.js (Apache-2.0), English LSTM model. https://github.com/naptha/tesseract.js
3. U.S. National Library of Medicine: RxNorm API (https://lhncbc.nlm.nih.gov/RxNav/APIs/) and MedlinePlus Connect (https://medlineplus.gov/medlineplus-connect/).

# Built with
Next.js, React, TypeScript, Tailwind CSS, tesseract.js, Tesseract OCR (LSTM), WebAssembly, Web Speech API, NLM RxNorm API, MedlinePlus Connect, Vitest, Playwright, GitHub Pages

# Links
- GitHub: https://github.com/boandme/clearlabel
- Website: https://boandme.github.io/clearlabel/
