"use client";
import { apiFetch, BASE_PATH } from "@/lib/api-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DoseIcon, SlotIcon, SpeakerIcon, WarnIcon } from "./Icons";
import { dailyPlan, daysInBottle, MEASURED, parseLabel, type ParsedLabel, type Slot } from "@/lib/sig";
import { fieldConfidence, recognize, type OcrResult } from "@/lib/ocr";
import { formOf } from "@/lib/namematch";
import { addEntry, amountText, dayView, entryFrom, SLOTS, type DayEntry } from "@/lib/myday";

const DAY_KEY = "clearlabel-myday-v1";
const VOICE_KEY = "clearlabel-voice-v1";

/** A slower reading voice, remembered on this device. */
function SlowVoice() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { try { setSlow(localStorage.getItem(VOICE_KEY) === "slow"); } catch {} }, []);
  return (
    <button type="button" className="btn btn-ghost" aria-pressed={slow} onClick={() => { const v = !slow; setSlow(v); try { localStorage.setItem(VOICE_KEY, v ? "slow" : "normal"); } catch {} }}>
      Slower voice
    </button>
  );
}

const SAMPLES = [
  { key: "metformin", label: "Two tablets twice daily" },
  { key: "lisinopril", label: "Once daily" },
  { key: "amoxicillin", label: "Antibiotic course" },
  { key: "ibuprofen", label: "As needed for pain" },
];

const SLOT_NAMES: Record<Slot, string> = { morning: "Morning", midday: "Midday", evening: "Evening", bedtime: "Bedtime" };
const ALL_SLOTS: Slot[] = ["morning", "midday", "evening", "bedtime"];

interface Drug { match: { rxcui: string; name: string; score: number } | null; otherForm?: string | null; medlineplus?: string | null }

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  let slow = false;
  try { slow = localStorage.getItem(VOICE_KEY) === "slow"; } catch {}
  u.rate = slow ? 0.7 : 0.9;
  window.speechSynthesis.speak(u);
  return true;
}

export function Reader() {
  const [img, setImg] = useState<string | null>(null);
  const [ocr, setOcr] = useState<OcrResult | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [drug, setDrug] = useState<Drug | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);


  const parsed: ParsedLabel | null = useMemo(() => (text.trim() ? parseLabel(text) : null), [text]);
  // the bottle's dose form, from the drug line ("20 MEQ TAB") or else the instruction ("TAKE 1 CAPSULE")
  const labelForm = parsed?.drug ? formOf(parsed.drug.source) ?? (parsed.form && ["tablet", "capsule"].includes(parsed.form.value) ? parsed.form.value : null) : null;
  const plan = useMemo(() => (parsed ? dailyPlan(parsed) : null), [parsed]);
  const [myDay, setMyDay] = useState<DayEntry[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DAY_KEY);
      if (raw) setMyDay(JSON.parse(raw));
    } catch {}
  }, []);
  const saveDay = (list: DayEntry[]) => {
    setMyDay(list);
    try {
      localStorage.setItem(DAY_KEY, JSON.stringify(list));
    } catch {}
  };

  useEffect(() => {
    const name = parsed?.drug?.value.name;
    setDrug(null);
    if (!name) return;
    const c = new AbortController();
    const form = labelForm ? `&form=${labelForm}` : "";
    apiFetch(`/api/drug?term=${encodeURIComponent(name)}${form}`, { signal: c.signal })
      .then((r) => r.json())
      .then((d) => d.ok && setDrug(d))
      .catch(() => {});
    return () => c.abort();
  }, [parsed?.drug?.value.name, labelForm]);

  async function run(src: Blob | string, preview: string) {
    setErr(null);
    setImg(preview);
    setOcr(null);
    setText("");
    setBusy("Loading the reading model…");
    setProgress(0);
    try {
      const r = await recognize(src, (p, status) => {
        setProgress(p);
        setBusy(status.includes("recogniz") ? "Reading the label…" : "Loading the reading model…");
      });
      setOcr(r);
      setText(r.text);
      setTimeout(() => resultRef.current?.focus(), 50);
    } catch {
      setErr("Couldn't read that image. Try a sharper, well-lit photo, held flat.");
    } finally {
      setBusy(null);
    }
  }

  const conf = (source?: string) => (source && ocr ? fieldConfidence(source, ocr.words) : null);
  const flag = (source?: string) => {
    const c = conf(source);
    return c !== null && c < 0.75;
  };
  const amountSrc = parsed?.amount?.source;
  const freqSrc = parsed?.frequency?.source;
  const uncertain = flag(amountSrc) || flag(freqSrc);
  const drugName = drug?.match?.name ?? parsed?.drug?.value.name;
  const speech = plan?.ok
    ? `${drugName ? `${drugName}${parsed?.drug?.value.strength ? `, ${parsed.drug.value.strength.toLowerCase()}` : ""}. ` : ""}${plan.sentence}${parsed?.food ? ` Take it ${parsed.food.value}.` : ""}${parsed?.start ? ` Start ${parsed.start.value}.` : ""}${parsed?.duration ? ` Continue ${parsed.duration.value}.` : ""}${parsed?.warnings.length ? ` Warnings: ${parsed.warnings.join(". ")}.` : ""} Check with your pharmacist if anything is unclear.`
    : "";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <section className="space-y-4 lg:col-span-2" aria-labelledby="in-h">
        <h2 id="in-h" className="sr-only">Label photo</h2>
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary text-lg" onClick={() => fileRef.current?.click()}>Take or choose a photo</button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Photo of a prescription label"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) run(f, URL.createObjectURL(f)); e.target.value = ""; }} />
          </div>
          <ul className="list-disc space-y-1 pl-5">
            <li>Lay the bottle on its side so the label is as flat as you can get it.</li>
            <li>Use bright light, without glare on the label.</li>
            <li>Fill the photo with the label and hold still.</li>
          </ul>
          <p className="text-muted">The photo is read on this device. It is never uploaded.</p>
          <div>
            <p className="label">Or try a fictional sample label</p>
            <div className="flex flex-wrap gap-2">
              {SAMPLES.map((s) => (
                <button key={s.key} className="btn btn-ghost" onClick={() => run(`${BASE_PATH}/samples/${s.key}.png`, `${BASE_PATH}/samples/${s.key}.png`)}>{s.label}</button>
              ))}
            </div>
          </div>
        </div>
        {img && (
          <div className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="The label photo being read" className="w-full" />
          </div>
        )}
        {ocr && !busy && ocr.confidence < 70 && (
          <div role="status" className="border-2 border-warn bg-warn-soft p-4 text-warn">
            <p className="font-bold">This photo was hard to read ({Math.round(ocr.confidence)}% confidence).</p>
            <p className="mt-1">Lay the bottle on its side, turn on a bright light, move closer so the label fills the photo, and try again.</p>
            <button className="btn btn-ghost mt-3" onClick={() => fileRef.current?.click()}>Take the photo again</button>
          </div>
        )}
        {busy && (
          <div className="card p-4" role="status" aria-live="polite">
            <p className="font-bold">{busy}</p>
            <div className="mt-2 h-4 border-2 border-ink bg-white" aria-hidden="true"><div className="h-full bg-brand transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          </div>
        )}
        {err && <p role="alert" className="border-2 border-coral bg-coral-soft px-4 py-3 text-coral">{err}</p>}
        {(ocr || text) && (
          <div className="card p-4">
            <label className="label" htmlFor="ocr-text">Text read from the label: fix any mistakes and the card updates</label>
            <textarea id="ocr-text" className="field h-52 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} />
            {ocr && <p className="mt-1 text-sm text-muted tabular">Read in {(ocr.ms / 1000).toFixed(1)} s · average word confidence {Math.round(ocr.confidence)}%</p>}
          </div>
        )}
      </section>

      <section ref={resultRef} tabIndex={-1} className="space-y-4 outline-none lg:col-span-3" aria-labelledby="out-h" aria-live="polite">
        <h2 id="out-h" className="sr-only">What the label says</h2>
        {!parsed && !busy && (
          <div className="card p-8 text-center text-muted">
            <p className="text-lg font-medium text-ink">Your medicine card will appear here.</p>
            <p className="mt-1">Large print, a picture of your day, and a button to hear it read aloud.</p>
          </div>
        )}
        {parsed && (
          <>
            <div className="card p-5">
              <p className="text-[min(1.875rem,8vw)] font-bold [overflow-wrap:anywhere] sm:text-3xl">{drugName ?? "Name not found"} {parsed.drug?.value.strength && <span className="text-muted">{parsed.drug.value.strength.toLowerCase()}</span>}</p>
              {drug?.match && parsed.drug && drug.match.name.toUpperCase() !== parsed.drug.value.name && (
                <p className="mt-1 text-sm text-muted">Label read as &ldquo;{parsed.drug.value.name}&rdquo;; matched to {drug.match.name} in the NLM RxNorm database.</p>
              )}
              {drug && !drug.match && drug.otherForm && parsed.drug && (
                <p className="mt-1 text-sm text-muted">The NLM RxNorm database lists this medicine, but its nearest entry is another form ({drug.otherForm}), so the label&rsquo;s own name is shown.</p>
              )}
              {drug && !drug.match && !drug.otherForm && parsed.drug && (
                <p className="mt-1 text-sm text-muted">This name wasn&rsquo;t found in the NLM RxNorm list as written. Check the spelling against the bottle.</p>
              )}
              {drug?.medlineplus && <a className="mt-2 inline-block font-bold text-brand underline underline-offset-4 hover:decoration-2" href={drug.medlineplus} target="_blank" rel="noreferrer">About this medicine on MedlinePlus</a>}
            </div>
            {plan?.ok ? (
              <div className={`card p-5 ${uncertain ? "!border-warn !border-4" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="text-3xl font-bold leading-snug">{plan.sentence}</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-primary" onClick={() => speak(speech)}><SpeakerIcon />Read aloud</button>
                    <SlowVoice />
                    {parsed && (() => {
                      const e = entryFrom(parsed, drugName ?? "Unnamed medicine");
                      if (!e) return null;
                      const added = myDay.some((x) => x.id === e.id);
                      return (
                        <button className="btn btn-ghost" disabled={added} onClick={() => saveDay(addEntry(myDay, e))}>
                          {added ? "Added to my day" : "Add to my day"}
                        </button>
                      );
                    })()}
                  </div>
                </div>
                {uncertain && (
                  <p className="mt-3 border-2 border-warn bg-warn-soft px-3 py-2 font-bold text-warn">
                    Part of this was hard to read. Compare it with the label, or ask your pharmacist.
                  </p>
                )}
                {plan.slots && plan.slots.length > 0 && parsed.amount && (
                  <div className="@container mt-5"><div className="grid grid-cols-2 gap-3 @md:grid-cols-4" aria-label="Your day">
                    {ALL_SLOTS.map((s) => {
                      const on = plan.slots!.includes(s);
                      const n = parsed.amount!.value.max;
                      const whole = Math.floor(n);
                      const frac = n - whole;
                      // measured amounts (5 mL, 500 mg) are written out: five cup pictures would read as five cups
                      const icons = n <= 6 && !MEASURED.has(parsed.form?.value ?? "");
                      return (
                        <div key={s} className={`bin p-2 text-center sm:p-3 ${on ? "bin-on" : "bin-off [&_svg]:opacity-40"}`}>
                          <SlotIcon slot={s} className="mx-auto h-12 w-12 text-ink" />
                          <p className="mt-1 text-[min(1.125rem,9cqi)] font-bold">{SLOT_NAMES[s]}</p>
                          <div className="mt-2 flex min-h-9 flex-wrap justify-center gap-1 text-ink">
                            {on && icons && Array.from({ length: whole }, (_, i) => <DoseIcon key={i} form={parsed.form?.value ?? "tablet"} />)}
                            {on && icons && frac > 0 && <DoseIcon form={parsed.form?.value ?? "tablet"} fraction={frac} />}
                            {on && !icons && <span className="text-lg font-semibold">{amountText({ amount: { min: n, max: n }, form: parsed.form?.value ?? "dose" })}</span>}
                          </div>
                          <p className="sr-only">{on ? amountText({ amount: { min: parsed.amount!.value.min === n ? n : parsed.amount!.value.min, max: n }, form: parsed.form?.value ?? "dose" }) : "none"}</p>
                        </div>
                      );
                    })}
                  </div></div>
                )}
                {parsed.amount && parsed.amount.value.min !== parsed.amount.value.max && (
                  <p className="mt-2 text-muted">The label gives a range; the picture shows the most per dose. Ask your pharmacist how many to take.</p>
                )}
                {parsed.frequency?.value.everyHours && !parsed.asNeeded && (
                  <p className="mt-2 text-muted">The label says every {parsed.frequency.value.everyHours} hours; the times above are a guide for a waking day.</p>
                )}
                <dl className="mt-5 grid border-t-2 border-ink sm:grid-cols-2 sm:gap-x-6">
                  {parsed.food && <div className="border-b border-line py-3"><dt className="text-muted">Food</dt><dd className="text-xl font-bold">{parsed.food.value}</dd></div>}
                  {parsed.start && <div className="border-b border-line py-3"><dt className="text-muted">Start</dt><dd className="text-xl font-bold">{parsed.start.value}</dd></div>}
                  {parsed.duration && <div className="border-b border-line py-3"><dt className="text-muted">How long</dt><dd className="text-xl font-bold">{parsed.duration.value}</dd></div>}
                  {parsed.route && <div className="border-b border-line py-3"><dt className="text-muted">How</dt><dd className="text-xl font-bold">{parsed.route.value}</dd></div>}
                  {parsed.quantity && <div className="border-b border-line py-3"><dt className="text-muted">In the bottle</dt><dd className="text-xl font-bold">{parsed.quantity.value}{daysInBottle(parsed, plan) !== null ? ` (about ${daysInBottle(parsed, plan)} days)` : ""}</dd></div>}
                  {parsed.refills && <div className="border-b border-line py-3"><dt className="text-muted">Refills</dt><dd className="text-xl font-bold">{parsed.refills.value}</dd></div>}
                </dl>
                {parsed.warnings.length > 0 && (
                  <ul className="mt-4 space-y-1.5">
                    {parsed.warnings.map((w) => <li key={w} className="sticker flex items-center gap-2 px-3 py-2"><WarnIcon className="h-6 w-6 shrink-0" />{w}</li>)}
                  </ul>
                )}
                <p className="mt-5 border-t-2 border-ink pt-3 font-bold">
                  Next: check this against the bottle. Then add it to My day, so all your medicines sit on one page you can print.
                </p>
              </div>
            ) : (
              <div className="card p-5">
                <p className="text-2xl font-bold">I couldn&apos;t turn this into a schedule.</p>
                {ocr && ocr.confidence < 70 && <p className="mt-2 font-bold">The photo was hard to read, so a clearer photo is the best next step.</p>}
                <ul className="mt-2 list-disc pl-5 text-muted">{plan?.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                {parsed.instruction && <p className="mt-3">The label says: <strong>{parsed.instruction.toLowerCase()}</strong></p>}
                <p className="mt-3 text-muted">Fix the text on the left if it was misread, or ask your pharmacist to explain the instructions.</p>
              </div>
            )}
            {parsed.instruction && (
              <div className="border-2 border-ink bg-paper p-4">
                <p className="text-muted">Exactly what the label says:</p>
                <p className="mt-1 font-mono">{parsed.instruction}</p>
                {parsed.fixes.length > 0 && <p className="mt-2 text-sm text-muted">Corrected likely misreadings: {parsed.fixes.join("; ")}.</p>}
              </div>
            )}
          </>
        )}
        {myDay.length > 0 && <MyDay list={myDay} onChange={saveDay} />}
        {parsed && (
          <>
            <p className="text-muted">
              ClearLabel only rearranges what your label says. It is an educational prototype, not a medical device. Always follow your pharmacist&apos;s and doctor&apos;s instructions.
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function MyDay({ list, onChange }: { list: DayEntry[]; onChange: (l: DayEntry[]) => void }) {
  const v = dayView(list);
  return (
    <section id="myday" className="card p-5" aria-labelledby="myday-h">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="myday-h" className="text-3xl font-bold">My day</h2>
          <p className="text-muted">
            {list.length} medicine{list.length > 1 ? "s" : ""} from {list.length > 1 ? "their" : "its"} labels, on one page.<span className="print:hidden"> Saved only in this browser.</span>
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => speak(v.speech + " Check with your pharmacist if anything is unclear.")}><SpeakerIcon />Read my day</button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              document.body.classList.add("print-myday");
              window.addEventListener("afterprint", () => document.body.classList.remove("print-myday"), { once: true });
              window.print();
            }}
          >
            Print my day
          </button>
        </div>
      </div>
      <div className="@container mt-4"><div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-4">
        {SLOTS.map((s) => (
          <div key={s} className={`bin p-3 ${v.bySlot[s].length ? "bin-on" : "bin-off [&_svg]:opacity-40"}`}>
            <div className="flex items-center gap-2">
              <SlotIcon slot={s} className="h-8 w-8 text-ink" />
              <p className="text-lg font-bold">{SLOT_NAMES[s]}</p>
            </div>
            {v.bySlot[s].length ? (
              <ul className="mt-2 space-y-1.5">
                {v.bySlot[s].map((x) => (
                  <li key={x.name} className="leading-snug">
                    <strong>{x.amount}</strong> {x.name}
                    {x.food && <span className="block text-sm text-muted">{x.food}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted">Nothing</p>
            )}
          </div>
        ))}
      </div></div>
      {v.notDaily.length > 0 && (
        <p className="mt-3 border-2 border-ink bg-paper px-3 py-2">
          <strong>Not every day:</strong> {v.notDaily.map((e) => e.sentence.replace(/\.$/, "") + ` (${e.name})`).join("; ")}. Mark the days on a calendar.
        </p>
      )}
      {v.asNeeded.length > 0 && (
        <p className="mt-3 border-2 border-ink bg-paper px-3 py-2">
          <strong>Only when needed:</strong> {v.asNeeded.map((e) => e.sentence.replace(/^Take /, "").replace(/\.$/, "") + ` (${e.name})`).join("; ")}
        </p>
      )}
      {v.busiest && v.busiest.count >= 3 && (
        <p className="mt-3 font-bold text-warn">{v.busiest.count} medicines at the same time of day. Ask your pharmacist whether they can be taken together.</p>
      )}
      <p className="mt-3 hidden text-sm print:block">From the medicine labels. Check with your pharmacist if anything is unclear.</p>
      <p className="mt-4 hidden print:block">For: ______________________________ &nbsp; Printed: {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
      <p className="mt-2 hidden print:block">Pharmacy phone: ______________________</p>
      <ul className="no-print mt-4 flex flex-wrap gap-2" aria-label="Medicines in my day">
        {list.map((e) => (
          <li key={e.id}>
            <button className="btn btn-ghost" onClick={() => onChange(list.filter((x) => x.id !== e.id))} aria-label={`Remove ${e.name} from my day`}>
              Remove {e.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
