import Link from "next/link";
import { DoseIcon, SlotIcon } from "@/components/Icons";
import { BASE_PATH } from "@/lib/api-client";

const SLOTS = ["morning", "midday", "evening", "bedtime"] as const;

export default function Home() {
  return (
    <>
      <section className="border-b-2 border-ink bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-12 lg:gap-12 lg:py-14">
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

      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 className="text-3xl font-bold">Reading a label isn&apos;t the same as understanding it</h2>
          <p className="mt-3 text-muted">
            In a study of 395 primary-care patients, most people with low literacy could repeat &ldquo;Take two tablets by mouth twice daily&rdquo;,
            but far fewer could count out how many pills that is in a day. That is why ClearLabel always states the total.
          </p>
        </div>
        <div className="lg:col-span-7">
          <table className="w-full text-left sm:text-lg">
            <caption className="sr-only">Findings from Davis et al. 2006</caption>
            <tbody>
              <tr className="border-y-2 border-ink">
                <td className="py-3 pr-3 align-top text-2xl font-bold sm:text-3xl tabular">70.7%</td>
                <td className="py-3">of patients with low literacy could correctly say the instruction</td>
              </tr>
              <tr className="border-b border-line">
                <td className="py-3 pr-3 align-top text-2xl font-bold sm:text-3xl text-coral tabular">34.7%</td>
                <td className="py-3">could show how many pills that means in a day</td>
              </tr>
              <tr className="border-b-2 border-ink">
                <td className="py-3 pr-3 align-top text-2xl font-bold sm:text-3xl tabular">2.98×</td>
                <td className="py-3">the risk of misunderstanding for people taking five or more prescription medicines</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-muted">Davis TC et al. Literacy and misunderstanding prescription drug labels. <i>Ann Intern Med</i> 2006.</p>
        </div>
      </section>

      <section className="border-t-2 border-ink bg-paper">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-12 lg:grid-cols-12">
          <h2 className="text-3xl font-bold lg:col-span-5">What it does, and where it stops</h2>
          <dl className="divide-y divide-line border-y-2 border-ink lg:col-span-7">
            {[
              ["Reads on your device", "A neural OCR model (Tesseract LSTM) runs in your browser. The photo is never uploaded."],
              ["Understands pharmacy shorthand", "BID, TID, “every 6 hours”, “1 to 2 tablets”, “as needed for pain”, “for 10 days”, with food, warnings."],
              ["Shows the day and adds it up", "Pictures for morning, midday, evening and bedtime, and the total per day said plainly. Read aloud with one button."],
              ["Puts your medicines on one page", "Add each card to My day to see every medicine by time of day, and print it for the fridge or a carer."],
              ["Knows when to stop", "Hard-to-read parts are flagged. If it can't be sure, it shows the label text instead of guessing."],
            ].map(([t, d]) => (
              <div key={t} className="grid gap-1 py-4 sm:grid-cols-5 sm:gap-6">
                <dt className="text-lg font-bold sm:col-span-2">{t}</dt>
                <dd className="text-muted sm:col-span-3">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
