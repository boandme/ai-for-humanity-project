import Link from "next/link";
import { DoseIcon, SlotIcon } from "@/components/Icons";

export default function Home() {
  return (
    <>
      <section className="border-b border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 lg:grid-cols-2 lg:items-center lg:py-16">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand">Healthcare · Accessibility</p>
            <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">A prescription label you can <span className="text-brand">see and hear.</span></h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              Point your phone at a pill bottle. On-device AI reads the label and turns &ldquo;TAKE TWO TABLETS BY MOUTH TWICE DAILY&rdquo; into a
              large-print card, a picture of your day, and a voice that reads it to you.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/read" className="btn btn-primary !px-5 !py-3 text-base">Read a label</Link>
              <Link href="/how" className="btn btn-ghost !px-5 !py-3 text-base">How it works</Link>
            </div>
            <p className="mt-4 text-sm text-muted">No account. The photo never leaves your device.</p>
          </div>
          <div className="card p-6 shadow-sm" aria-label="Example medicine card">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted">Example</p>
            <p className="mt-1 text-2xl font-bold">Metformin <span className="text-muted">500 mg</span></p>
            <p className="mt-3 text-xl font-semibold">Take 2 tablets, 2 times a day. That is 4 tablets a day.</p>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {(["morning", "midday", "evening", "bedtime"] as const).map((s) => {
                const on = s === "morning" || s === "evening";
                return (
                  <div key={s} className={`rounded-xl border-2 p-2 text-center ${on ? "border-brand bg-brand-soft" : "border-dashed border-line text-muted [&_svg]:opacity-40"}`}>
                    <SlotIcon slot={s} className="mx-auto h-10 w-10" />
                    <p className="text-sm font-semibold capitalize">{s}</p>
                    <div className="mt-1 flex min-h-8 justify-center gap-1">{on && <><DoseIcon form="tablet" className="h-7 w-7" /><DoseIcon form="tablet" className="h-7 w-7" /></>}</div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-sm"><strong>Food:</strong> with meals</p>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="text-2xl font-semibold tracking-tight">Reading a label isn&apos;t the same as understanding it</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <figure className="card p-5">
            <p className="text-4xl font-semibold text-brand tabular">70.7%</p>
            <figcaption className="mt-2 text-sm text-muted">of patients with low literacy could correctly say the instruction &ldquo;Take two tablets by mouth twice daily&rdquo;…</figcaption>
          </figure>
          <figure className="card p-5">
            <p className="text-4xl font-semibold text-coral tabular">34.7%</p>
            <figcaption className="mt-2 text-sm text-muted">…but only this many could show how many pills that means in a day.</figcaption>
          </figure>
          <figure className="card p-5">
            <p className="text-4xl font-semibold text-brand tabular">2.98×</p>
            <figcaption className="mt-2 text-sm text-muted">adjusted relative risk of misunderstanding for people taking five or more prescription medicines.</figcaption>
          </figure>
        </div>
        <p className="mt-3 text-xs text-muted">Davis TC et al. Literacy and misunderstanding prescription drug labels. <i>Ann Intern Med</i> 2006 (395 primary-care patients).</p>
      </section>
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-4">
          {[
            ["Reads on your device", "A neural OCR model (Tesseract LSTM) runs in your browser. The photo is never uploaded."],
            ["Understands pharmacy shorthand", "BID, TID, “every 6 hours”, “1 to 2 tablets”, “as needed for pain”, “for 10 days”, with food, warnings."],
            ["Shows the day, adds it up", "Pictures for morning, midday, evening and bedtime, and the total per day stated plainly."],
            ["Knows when to stop", "Hard-to-read parts are flagged. If it can't be sure, it shows the label text instead of guessing."],
          ].map(([t, d]) => <div key={t}><h3 className="text-lg font-semibold">{t}</h3><p className="mt-2 text-muted">{d}</p></div>)}
        </div>
      </section>
    </>
  );
}
