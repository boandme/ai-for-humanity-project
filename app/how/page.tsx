import type { Metadata } from "next";

export const metadata: Metadata = { title: "How it works · ClearLabel" };

export default function How() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 leading-relaxed">
      <h1 className="text-3xl font-bold sm:text-4xl">From photo to a day you can see</h1>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">1. On-device reading (AI)</h2>
      <p className="mt-2">
        The photo is upscaled and converted to high-contrast greyscale in the browser, then read by Tesseract&apos;s LSTM neural-network OCR
        (tesseract.js, English model). The model files are served by ClearLabel itself and run in a Web Worker, so the image never leaves the
        device. Every word comes with a confidence score.
      </p>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">2. Understanding the instructions</h2>
      <p className="mt-2">
        A parser finds the instruction block (it starts with a dosing verb such as TAKE, INHALE or INSTILL, and ends at the next field such as
        QTY). It fixes common OCR confusions (&ldquo;TAKE l TABLET&rdquo; → 1) and extracts the amount (including halves and ranges), form, route,
        frequency (daily, BID, TID, QID, every N hours, at bedtime, weekly, every other day), as-needed use and reason, maximum per day, duration, when to start,
        food instructions and auxiliary warnings. Each field keeps the exact label text it came from.
      </p>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">3. Drug name matching</h2>
      <p className="mt-2">
        Only the drug name is sent out: to the NLM RxNorm approximate-match service to correct misreadings, then to MedlinePlus
        Connect for a patient-friendly information page. No other label text, and no photo, leaves the device. A match is
        shown only when it spells the same medicine in the same dose form as the bottle (RxNorm&rsquo;s nearest entry for
        &ldquo;METFORMIN ER&rdquo; is a liquid, not the tablet); otherwise the card keeps the label&rsquo;s own name.
      </p>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">4. Showing the day, safely</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-6">
        <li>Times a day map to morning / midday / evening / bedtime pictures; &ldquo;at bedtime&rdquo; and &ldquo;in the morning&rdquo; are respected.</li>
        <li>The total per day is stated (&ldquo;2 tablets, 2 times a day. That is 4 tablets a day.&rdquo;), because saying an instruction and counting it out are different skills.</li>
        <li>As-needed medicines get no fixed schedule, only the label&apos;s maximum.</li>
        <li>If the amount or frequency is missing, ClearLabel shows the label text and says it can&apos;t make a schedule. It does the same when the label has
          more than one step or amount (1 tablet in the morning and 2 at bedtime, a first-day dose, a taper), or a range of hours
          that isn&apos;t as needed: those stay with your pharmacist. If a field&apos;s OCR confidence is below 75%, it asks you to check.</li>
        <li>Large text and high contrast from the top of every page, remembered on the device, and read-aloud through the browser&apos;s speech synthesis, with a slower voice if you want it.</li>
        <li>My day merges the cards you add into one page by time of day. Only labels with a clear schedule can be added; as-needed medicines stay in their own list with their limits. It is kept only in this browser and prints on one page.</li>
      </ul>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">5. Testing</h2>
      <p className="mt-2">
        128 automated tests, including a battery of 244 label wordings of the kinds pharmacies print, kept as a snapshot: any change to what a card says,
        or to its Food line, shows up for review. They cover common phrasings and pharmacy shorthand (BID, B.I.D., QAM, HS, every 6 and
        8 hours, clock times, named meals and weekdays), amounts written many ways (&ldquo;one and one-half&rdquo;, &ldquo;1-1/2&rdquo;, a
        quarter tablet, &ldquo;.5 mL&rdquo;, &ldquo;1,000 mg&rdquo;, &ldquo;2.5MG&rdquo;, cc and teaspoons), OCR slips inside words
        (&ldquo;TW1CE&rdquo;, &ldquo;DA1LY&rdquo;), dose ranges kept apart from hour ranges, as-needed medicines with a daily limit in any of
        its wordings, which eye, ear or nostril, food and water rules, and warning lines that must never change the schedule. They also
        cover the refusals: split doses, first-day doses, tapers, exception days, a range of times a day, a schedule plus extra doses,
        and limits that can&rsquo;t be read. The four fictional sample labels were read end to end by the same OCR model.
      </p>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">Limits</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-6">
        <li>English labels in US pharmacy style; curved bottles, glare and very small print reduce accuracy.</li>
        <li>Tapers, sliding scales and complex regimens are shown as text, not schedules.</li>
        <li>Educational prototype, not clinically validated. It doesn&apos;t replace a pharmacist.</li>
      </ul>
      <h2 className="mt-8 border-t-2 border-ink pt-3 text-2xl font-bold">Credits</h2>
      <ol className="mt-2 list-decimal space-y-1.5 pl-6">
        <li>Davis TC, Wolf MS, Bass PF, et al. Literacy and misunderstanding prescription drug labels. <i>Ann Intern Med</i> 2006. PMID 17135578.</li>
        <li>Tesseract OCR (Apache-2.0) and tesseract.js (Apache-2.0), English LSTM model.</li>
        <li>U.S. National Library of Medicine: RxNorm API (rxnav.nlm.nih.gov) and MedlinePlus Connect.</li>
      </ol>
    </article>
  );
}
