import { FORM_KEYS, formAgrees, nameAgrees } from "@/lib/namematch";


/**
 * Normalise an OCR'd drug name with the NLM RxNorm approximate-match API, then look up the patient-friendly
 * MedlinePlus page through MedlinePlus Connect. Both are free public NLM services that need no key.
 * Only the drug name is sent to NLM, never other label text; the label's dose form ("tablet") only picks among the answers.
 */
export async function GET(req: Request) {
  const term = (new URL(req.url).searchParams.get("term") ?? "").replace(/[^A-Za-z0-9 \-]/g, " ").trim().slice(0, 60);
  if (term.length < 3) return Response.json({ ok: false, error: "Give at least three letters of the drug name." }, { status: 400 });
  try {
    const r = await fetch(`https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${encodeURIComponent(term)}&maxEntries=5`, { signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    const cands: { rxcui: string; name?: string; score: string }[] = d?.approximateGroup?.candidate ?? [];
    const form = new URL(req.url).searchParams.get("form");
    const labelForm = form && FORM_KEYS.includes(form) ? form : null;
    // the nearest named entry, unless it is another dose form and a later one is the label's form
    let best = cands.find((c) => c.name && formAgrees(labelForm, c.name)) ?? cands.find((c) => c.name) ?? cands[0];
    if (!best) return Response.json({ ok: true, match: null });
    let name = best.name;
    // candidates can come without a name, and an old RxNorm id has no properties: try the next few
    for (const c of best.name ? [] : [...new Map(cands.map((x) => [x.rxcui, x])).values()].slice(0, 3)) {
      const p = await fetch(`https://rxnav.nlm.nih.gov/REST/rxcui/${c.rxcui}/properties.json`, { signal: AbortSignal.timeout(8000) }).then((x) => x.json()).catch(() => null);
      if (p?.properties?.name) { best = c; name = p.properties.name; break; }
    }
    // a match that spells a different medicine is not a match: keep the label's own name and send no link
    if (!name || !nameAgrees(term, name)) return Response.json({ ok: true, match: null, medlineplus: null });
    const sameForm = formAgrees(labelForm, name);
    let link: string | null = null;
    try {
      const m = await fetch(
        `https://connect.medlineplus.gov/service?mainSearchCriteria.v.cs=2.16.840.1.113883.6.88&mainSearchCriteria.v.c=${best.rxcui}&knowledgeResponseType=application/json`,
        { signal: AbortSignal.timeout(8000) },
      ).then((x) => x.json());
      const href: string | undefined = m?.feed?.entry?.[0]?.link?.[0]?.href;
      if (href && href.startsWith("https://medlineplus.gov/")) link = href.split("?")[0];
    } catch {
      link = null;
    }
    return Response.json(
      // another dose form of the same medicine: keep the label's name on the card, but the MedlinePlus page still applies
      { ok: true, match: sameForm ? { rxcui: best.rxcui, name, score: Number(best.score) } : null, otherForm: sameForm ? null : name, medlineplus: link },
      { headers: { "Cache-Control": "public, max-age=86400" } },
    );
  } catch {
    return Response.json({ ok: false, error: "The NLM drug-name service didn't answer. The label text is still shown." }, { status: 502 });
  }
}
