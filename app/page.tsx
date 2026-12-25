import Link from "next/link";
import { DoseIcon, SlotIcon } from "@/components/Icons";
import { BASE_PATH } from "@/lib/api-client";

const SLOTS = ["morning", "midday", "evening", "bedtime"] as const;

export default function Home() {
  return (
    <>
      <section className="border-b-2 border-ink bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-12 lg:gap-12 lg:py-16">
          <div className="lg:col-span-5">
            <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Read your pill bottle in large print, and hear it out loud.</h1>
            <p className="mt-4 text-xl text-muted">
              For older adults, people with low vision or limited reading, and the family who help them. Take a photo of the label: ClearLabel
              reads it on your phone and shows how many to take at each time of day.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/read" className="btn btn-primary text-xl">Read a label</Link>
              <Link href="/how" className="py-2 font-bold text-brand underline underline-offset-4 hover:decoration-2">How it works</Link>
            </div>
            <p className="mt-4 text-muted">No account. The photo never leaves your device.</p>
          </div>

          <figure className="lg:col-span-7" aria-label="A sample label and the card ClearLabel makes from it">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_3fr] sm:items-center">
              <div>
                <p className="font-bold">The label says</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${BASE_PATH}/samples/metformin.png`} alt="Fictional sample label: Metformin HCL 500 mg tablet. Take two tablets by mouth twice daily with meals." className="mt-2 w-full border-2 border-ink" />
                <p className="mt-2 font-mono text-sm">TAKE TWO TABLETS BY MOUTH TWICE DAILY WITH MEALS</p>
              </div>
              <div className="card p-4">
                <p className="font-bold">ClearLabel shows</p>
                <p className="mt-1 text-2xl font-bold">Metformin <span className="text-muted">500 mg</span></p>
                <p className="mt-2 text-xl font-bold leading-snug">Take 2 tablets, 2 times a day. That is 4 tablets a day.</p>
                <div className="@container mt-3"><div className="grid grid-cols-2 gap-2 @xs:grid-cols-4">
                  {SLOTS.map((s) => {
                    const on = s === "morning" || s === "evening";
                    return (
                      <div key={s} className={`bin p-1.5 text-center ${on ? "bin-on" : "bin-off [&_svg]:opacity-40"}`}>
                        <SlotIcon slot={s} className="mx-auto h-9 w-9 text-ink" />
                        <p className="text-sm font-bold capitalize">{s}</p>
                        <div className="mt-1 flex min-h-7 justify-center gap-0.5 text-ink">{on && <><DoseIcon form="tablet" className="h-6 w-6" /><DoseIcon form="tablet" className="h-6 w-6" /></>}</div>
                      </div>
                    );
                  })}
                </div></div>
                <p className="mt-3"><strong>Food:</strong> with meals</p>
              </div>
            </div>
            <figcaption className="mt-3 text-muted">A fictional sample label, read by the same on-device model you use on the next page.</figcaption>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-3xl font-bold sm:text-4xl">Reading a label isn&apos;t the same as understanding it</h2>
        <p className="mt-3 max-w-3xl text-lg text-muted">
          In a study of 395 primary-care patients, most people with low literacy could repeat &ldquo;Take two tablets by mouth twice daily&rdquo;,
          but far fewer could count out how many pills that is in a day. That is why ClearLabel always states the total.
        </p>
        <figure className="mt-8 space-y-6">
          <IconRow pct={70.7} label="could say the instruction correctly" />
          <IconRow pct={34.7} label="could show how many pills that means in a day" />
          <figcaption className="border-t-2 border-ink pt-3 text-muted">
            Patients with low literacy, out of every 10. People taking five or more prescription medicines had 2.98 times the risk of
            misunderstanding a label. Davis TC et al., <i>Ann Intern Med</i> 2006.
          </figcaption>
        </figure>
      </section>

      <section className="border-t-2 border-ink bg-paper">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 className="text-3xl font-bold sm:text-4xl">What it does, and where it stops</h2>
          <dl className="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2">
            {[
              ["Reads on your device", "A neural OCR model (Tesseract LSTM) runs in your browser. The photo is never uploaded."],
              ["Understands pharmacy shorthand", "BID, TID, “every 6 hours”, “1 to 2 tablets”, “as needed for pain”, “for 10 days”, with food, warnings."],
              ["Shows the day and adds it up", "Pictures for morning, midday, evening and bedtime, and the total per day said plainly. Read aloud with one button."],
              ["Puts your medicines on one page", "Add each card to My day to see every medicine by time of day, and print it for the fridge or a carer."],
              ["Knows when to stop", "Hard-to-read parts are flagged. If it can't be sure, it shows the label text instead of guessing."],
              ["Never changes your instructions", "It only rearranges what the label says. Your pharmacist and doctor have the last word."],
            ].map(([t, d]) => (
              <div key={t} className="border-t-2 border-ink pt-3">
                <dt className="text-xl font-bold">{t}</dt>
                <dd className="mt-1 text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}

/** Ten tablets, filled in proportion: a picture of "x out of 10". */
function IconRow({ pct, label }: { pct: number; label: string }) {
  const filled = pct / 10;
  return (
    <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[auto_1fr] sm:gap-6">
      <div className="flex flex-wrap gap-1" role="img" aria-label={`${pct}% ${label}: about ${Math.round(filled)} out of 10`}>
        {Array.from({ length: 10 }, (_, i) => {
          const f = Math.max(0, Math.min(1, filled - i));
          return (
            <svg key={i} viewBox="0 0 32 32" className="h-8 w-8 sm:h-10 sm:w-10" aria-hidden="true">
              <defs><clipPath id={`c${pct}-${i}`}><rect x="0" y="0" width={32 * f} height="32" /></clipPath></defs>
              <circle cx="16" cy="16" r="13" fill="#fff" stroke="currentColor" strokeWidth="2" />
              <circle cx="16" cy="16" r="13" className="fill-brand" clipPath={`url(#c${pct}-${i})`} />
              <path d="M5 16h22" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          );
        })}
      </div>
      <p className="text-lg"><strong className="text-2xl tabular">{pct}%</strong> {label}</p>
    </div>
  );
}
