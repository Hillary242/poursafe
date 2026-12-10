"use client";

import { useEffect, useMemo, useState } from "react";
import { SignPad } from "@/app/SignPad";

/**
 * MOCK-UP — "THE DAILY REPORT RUNS THE DAY" (her roadmap, 14 Nov; asked to
 * mock first, 10 Dec). Fake data, nothing saved, English only. It shows:
 *   - a Today screen per site: the day's report in small cards, done as the
 *     day happens (morning / during the day / end of day), not one long form;
 *   - "What's happening today" answers that open forms (pour → Pre-Pour, each
 *     piece of equipment → its own inspection, nets on floors → one grid);
 *   - Today's forms with done / open marks; a changed answer removes a blank
 *     form and asks before removing one with answers in it;
 *   - a grid form, one floor at a time, carried from yesterday, copy the floor above;
 *   - "Saved on this phone" / "Synced" (a demo signal switch);
 *   - close-out: what's open, ONE signature for the day, the packet.
 */

type V = "yes" | "no" | "na" | undefined;
type Answers = Record<string, unknown>;

const SITE = "29-10 Northern Blvd";
const CSM = "Filipe Padinha";
const EQUIPMENT = ["Power buggy", "Concrete placing boom", "Forklift", "Crane", "Hoist"];
const FLOORS = Array.from({ length: 13 }, (_, i) => i + 2);
const YESTERDAY = { equipment: ["Power buggy", "Forklift"], hnets: [4, 8, 12], vnets: [] as number[] };

const CHECKS: Record<string, string[]> = {
  prepour: [
    "Formwork inspected and signed off by the formwork inspector",
    "Reshores and shores in place per the drawings",
    "Perimeter protection in place on the pour deck",
    "Truck access and washout area set up",
    "Pump or boom on stable ground, outriggers padded",
    "Crew briefed on the pour plan",
  ],
  equip: [
    "Operator's pre-use inspection done",
    "Horn, lights and back-up alarm work",
    "No leaks, damage or missing guards",
    "Operator trained and card on them",
    "Fire extinguisher on board",
  ],
  wind: [
    "Loose material secured or removed from the deck",
    "Netting and tarps checked",
    "Crane and hoist wind limits reviewed",
    "Crew told about the shut-down plan",
  ],
};

/** The Daily Log, cut into the pieces of a day. */
const LOG = [
  { id: "site", when: "Morning", title: "Site, crew & weather", sub: "From yesterday and the forecast — check it" },
  { id: "toolbox", when: "Morning", title: "Toolbox talk", sub: "Topic and who attended" },
  { id: "inspections", when: "During the day", title: "Inspections done today", sub: "Fills itself from today's forms" },
  { id: "issues", when: "End of day", title: "Anything unsatisfactory?", sub: "Explain anything marked No" },
  { id: "notes", when: "End of day", title: "Today's operation & notes", sub: "What happened on site today" },
] as const;

/** A form's name from its id — also for one that just dropped off the list. */
const titleOf = (id: string) =>
  id.startsWith("eq:") ? `The ${id.slice(3)} inspection`
  : ({ prepour: "The Pre-Pour Checklist", hnets: "The horizontal net inspection", vnets: "The vertical net inspection", wind: "The High Wind Action Plan" } as Record<string, string>)[id] ?? id;

type FormRef = { id: string; title: string; kind: "log" | "check" | "grid"; checks?: string[]; why?: string };

export function TodayDemo() {
  // What's happening today
  const [pour, setPour] = useState<boolean | null>(null);
  const [equipment, setEquipment] = useState<string[]>([]);
  const [hnets, setHnets] = useState<number[]>([]);
  const [vnets, setVnets] = useState<number[]>([]);
  const [wind, setWind] = useState<boolean | null>(null);
  // Every form's answers, by form id
  const [data, setData] = useState<Record<string, Answers>>({ "log:site": { crew: "14", gc: "Tishman — Joe Russo", weather: "38°F · gusts 22 mph" } });
  const [kept, setKept] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ ids: string[]; undo: () => void } | null>(null);
  const [signal, setSignal] = useState(true);
  const [sync, setSync] = useState<"synced" | "syncing" | "phone">("synced");
  const [stage, setStage] = useState<"today" | "close" | "done">("today");

  // Any change "saves on the phone" first, then syncs when there's signal.
  const touched = () => setSync(signal ? "syncing" : "phone");
  useEffect(() => {
    if (sync !== "syncing") return;
    const h = setTimeout(() => setSync("synced"), 900);
    return () => clearTimeout(h);
  }, [sync]);
  useEffect(() => { if (signal && sync === "phone") setSync("syncing"); }, [signal]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every screen opens at its top.
  useEffect(() => { window.scrollTo(0, 0); }, [open, stage]);

  const forms: FormRef[] = useMemo(() => {
    const list: FormRef[] = [{ id: "log", title: "CSM Daily Log", kind: "log" }];
    if (pour || kept.includes("prepour")) list.push({ id: "prepour", title: "Pre-Pour Checklist", kind: "check", checks: CHECKS.prepour, why: "Pouring today" });
    for (const e of EQUIPMENT) if (equipment.includes(e) || kept.includes(`eq:${e}`))
      list.push({ id: `eq:${e}`, title: `${e} inspection`, kind: "check", checks: CHECKS.equip, why: "Equipment in use" });
    if (hnets.length || kept.includes("hnets")) list.push({ id: "hnets", title: `Horizontal nets — ${hnets.length} floor${hnets.length === 1 ? "" : "s"}`, kind: "grid", why: "Nets on floors" });
    if (vnets.length || kept.includes("vnets")) list.push({ id: "vnets", title: `Vertical nets — ${vnets.length} floor${vnets.length === 1 ? "" : "s"}`, kind: "grid", why: "Vertical nets" });
    if (wind || kept.includes("wind")) list.push({ id: "wind", title: "High Wind Action Plan", kind: "check", checks: CHECKS.wind, why: "High wind forecast" });
    return list;
  }, [pour, equipment, hnets, vnets, wind, kept]);

  const has = (id: string) => Object.values(data[id] ?? {}).some((v) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length));
  const status = (f: FormRef): "done" | "part" | "new" => {
    if (f.kind === "log") {
      const n = LOG.filter((s) => logDone(s.id)).length;
      return n === LOG.length ? "done" : n ? "part" : "new";
    }
    if (f.kind === "check") {
      const d = data[f.id] ?? {};
      const n = f.checks!.filter((_, i) => d[`q${i}`]).length;
      return n === f.checks!.length ? "done" : n ? "part" : "new";
    }
    const floors = f.id === "hnets" ? hnets : vnets;
    const d = data[f.id] ?? {};
    const n = floors.filter((fl) => d[`${fl}:a`] && d[`${fl}:b`]).length;
    return floors.length && n === floors.length ? "done" : n ? "part" : "new";
  };
  function logDone(id: string) {
    const d = data[`log:${id}`] ?? {};
    if (id === "site") return !!d.ok;
    if (id === "toolbox") return !!d.topic;
    if (id === "inspections") return true;
    if (id === "issues") return d.any === "no" || (d.any === "yes" && !!d.what);
    return !!(d.text as string | undefined)?.trim();
  }

  /** Turning an answer off: blank forms go quietly; ones with answers ask first. */
  const dropping = (ids: string[], undo: () => void) => {
    const withData = ids.filter(has);
    if (withData.length) setAsk({ ids: withData, undo });
  };
  const added = (ids: string[]) => { setFresh((f) => [...f, ...ids]); setTimeout(() => setFresh((f) => f.filter((x) => !ids.includes(x))), 2500); };

  const togglePour = (v: boolean) => {
    const before = pour;
    setPour(v); touched();
    if (v) added(["prepour"]);
    else if (before) dropping(["prepour"], () => setPour(true));
  };
  const toggleWind = (v: boolean) => {
    const before = wind;
    setWind(v); touched();
    if (v) added(["wind"]);
    else if (before) dropping(["wind"], () => setWind(true));
  };
  const toggleEquip = (e: string) => {
    touched();
    if (equipment.includes(e)) { setEquipment(equipment.filter((x) => x !== e)); dropping([`eq:${e}`], () => setEquipment((l) => [...l, e])); }
    else { setEquipment([...equipment, e]); added([`eq:${e}`]); }
  };
  const toggleFloor = (which: "hnets" | "vnets", fl: number) => {
    const list = which === "hnets" ? hnets : vnets, setL = which === "hnets" ? setHnets : setVnets;
    touched();
    if (list.includes(fl)) {
      const next = list.filter((x) => x !== fl);
      setL(next);
      if (!next.length) dropping([which], () => setL([fl]));
    } else { setL([...list, fl].sort((a, b) => a - b)); if (!list.length) added([which]); }
  };
  const sameAsYesterday = () => {
    setEquipment(YESTERDAY.equipment); setHnets(YESTERDAY.hnets); setVnets(YESTERDAY.vnets);
    added([...YESTERDAY.equipment.map((e) => `eq:${e}`), "hnets"]); touched();
  };
  const put = (form: string, k: string, v: unknown) => { setData((d) => ({ ...d, [form]: { ...(d[form] ?? {}), [k]: v } })); touched(); };

  const done = forms.filter((f) => status(f) === "done").length;
  const syncPill = (
    <button type="button" className={`tdy-sync ${sync}`} onClick={() => { setSignal(!signal); if (!signal) setSync("syncing"); }}
      title="Demo: tap to switch signal on and off">
      <i aria-hidden>{signal ? "📶" : "✈"}</i>
      {sync === "synced" ? "Synced" : sync === "syncing" ? "Syncing…" : "Saved on this phone"}
    </button>
  );

  // ---------- an open form or log section ----------
  if (open && stage === "today") {
    const back = () => setOpen(null);
    if (open.startsWith("log:")) return <LogSection id={open.slice(4)} d={data[open] ?? {}} put={(k, v) => put(open, k, v)} back={back} forms={forms} status={status} sync={syncPill} />;
    const f = forms.find((x) => x.id === open);
    if (!f) return <div className="tdy"><p className="fld-info">That form is no longer called for.</p><button type="button" className="fld-big" onClick={back}>Back to today</button></div>;
    if (f.kind === "grid") {
      const floors = f.id === "hnets" ? hnets : vnets;
      return <GridForm f={f} floors={floors} d={data[f.id] ?? {}} put={(k, v) => put(f.id, k, v)} back={back} sync={syncPill}
        addFloor={(fl) => toggleFloor(f.id as "hnets" | "vnets", fl)} />;
    }
    return <CheckForm f={f} d={data[f.id] ?? {}} put={(k, v) => put(f.id, k, v)} back={back} sync={syncPill}
      last={f.id.startsWith("eq:") ? "Yesterday's answers for this machine" : null} />;
  }

  if (stage === "close") return <CloseOut forms={forms} status={status} back={() => setStage("today")} done={() => setStage("done")} open={(id) => { setStage("today"); setOpen(id); }} />;
  if (stage === "done") return <Packet forms={forms} status={status} reopen={() => setStage("today")} />;

  // ---------- TODAY ----------
  return (
    <div className="tdy">
      <div className="tdy-demo">Mock-up — nothing here is saved. Tap anything. <button type="button" onClick={() => location.reload()}>Start over</button></div>
      <div className="tdy-hello">
        <div>
          <span className="fld-mut">Wednesday, December 10</span>
          <h1 className="fld-h1">Good morning, Filipe</h1>
        </div>
        {syncPill}
      </div>
      <div className="tdy-progress"><b>{done} of {forms.length}</b> forms done today<span style={{ width: `${(done / forms.length) * 100}%` }} /></div>

      {/* 1. What's happening today — each answer opens the forms it calls for */}
      <section className="fld-card tdy-card">
        <div className="tdy-card-h"><h2>What's happening today?</h2>
          <button type="button" className="tdy-same" onClick={sameAsYesterday}>↺ Same as yesterday</button></div>
        <p className="fld-mut tdy-hint">Each answer adds the forms it needs to Today's forms.</p>

        <div className="tdy-q"><span>Pouring concrete today?</span>
          <div className="fld-yna two">
            <button type="button" className={`${pour === true ? "on " : ""}yes`} onClick={() => togglePour(true)}>Yes</button>
            <button type="button" className={`${pour === false ? "on " : ""}na`} onClick={() => togglePour(false)}>No</button>
          </div>
          <small className="fld-mut">Pour calendar: L9 slab pour today, 7:00 AM</small>
        </div>

        <div className="tdy-q"><span>Equipment in use</span>
          <div className="fld-chips">{EQUIPMENT.map((e) => <button key={e} type="button" className={equipment.includes(e) ? "on" : ""} onClick={() => toggleEquip(e)}>{e}</button>)}</div>
          <small className="fld-mut">This job's list · one inspection per machine</small>
        </div>

        <div className="tdy-q"><span>Horizontal nets on floors</span>
          <div className="fld-chips tdy-floors">{FLOORS.map((fl) => <button key={fl} type="button" className={hnets.includes(fl) ? "on" : ""} onClick={() => toggleFloor("hnets", fl)}>{fl}</button>)}</div>
          <small className="fld-mut">Yesterday: floors 4, 8, 12</small>
        </div>

        <div className="tdy-q"><span>Vertical nets inspected on floors</span>
          <div className="fld-chips tdy-floors">{FLOORS.map((fl) => <button key={fl} type="button" className={vnets.includes(fl) ? "on" : ""} onClick={() => toggleFloor("vnets", fl)}>{fl}</button>)}</div>
        </div>

        <div className="tdy-q"><span>High wind expected?</span>
          <div className="fld-yna two">
            <button type="button" className={`${wind === true ? "on " : ""}yes`} onClick={() => toggleWind(true)}>Yes</button>
            <button type="button" className={`${wind === false ? "on " : ""}na`} onClick={() => toggleWind(false)}>No</button>
          </div>
          <small className="fld-mut">Forecast: gusts to 38 mph after 2 PM</small>
        </div>
      </section>

      {/* 2. Today's forms */}
      <h2 className="fld-h2">Today's forms</h2>
      <div className="tdy-forms">
        {forms.map((f) => {
          const st = status(f);
          return (
            <button key={f.id} type="button" className={`tdy-form ${st}${fresh.includes(f.id) ? " fresh" : ""}`}
              onClick={() => (f.kind === "log" ? document.getElementById("tdy-log")?.scrollIntoView({ behavior: "smooth" }) : setOpen(f.id))}>
              <span className="tdy-tick" aria-hidden>{st === "done" ? "✓" : st === "part" ? "◐" : ""}</span>
              <span className="tdy-form-t"><b>{f.title}</b>
                <small>{f.kind === "log" ? "Below, a piece at a time" : kept.includes(f.id) && !f.why ? "" : f.why ? `Because: ${f.why}` : ""}
                  {fresh.includes(f.id) && <em> · just added</em>}</small></span>
              <span className={`tdy-chip ${st}`}>{st === "done" ? "Done" : st === "part" ? "Started" : "To do"}</span>
            </button>
          );
        })}
      </div>

      {/* 3. The Daily Log, in the pieces of a day */}
      <h2 className="fld-h2" id="tdy-log">CSM Daily Log — a piece at a time</h2>
      {(["Morning", "During the day", "End of day"] as const).map((when) => (
        <div key={when} className="tdy-when">
          <span className="tdy-when-h">{when}</span>
          {LOG.filter((s) => s.when === when).map((s) => {
            const ok = logDone(s.id);
            return (
              <button key={s.id} type="button" className={`tdy-form ${ok ? "done" : "new"}`} onClick={() => setOpen(`log:${s.id}`)}>
                <span className="tdy-tick" aria-hidden>{ok ? "✓" : ""}</span>
                <span className="tdy-form-t"><b>{s.title}</b><small>{s.id === "inspections" ? `${forms.filter((f) => f.kind !== "log" && status(f) === "done").length} of ${forms.length - 1} filed` : s.sub}</small></span>
                <span className="tdy-chev" aria-hidden>›</span>
              </button>
            );
          })}
        </div>
      ))}

      <div className="fld-foot">
        <button type="button" className="fld-big" onClick={() => setStage("close")}>Close out the day ({done}/{forms.length} done)</button>
      </div>

      {ask && (
        <div className="tdy-modal" role="dialog" aria-modal="true">
          <div className="fld-card">
            <h2>Keep what's filled in?</h2>
            <p>{ask.ids.map(titleOf).join(", ")} already {ask.ids.length > 1 ? "have" : "has"} answers. Your change means {ask.ids.length > 1 ? "they're" : "it's"} no longer needed.</p>
            <button type="button" className="fld-big" onClick={() => { setKept((k) => [...k, ...ask.ids]); setAsk(null); }}>Keep it</button>
            <button type="button" className="fld-big ghost" onClick={() => { setData((d) => { const n = { ...d }; ask.ids.forEach((i) => delete n[i]); return n; }); setAsk(null); }}>Remove it and its answers</button>
            <button type="button" className="fld-link" onClick={() => { ask.undo(); setAsk(null); }}>Undo my change</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */

function Head({ title, back, sync, sub }: { title: string; back: () => void; sync: React.ReactNode; sub?: string }) {
  return (
    <>
      <div className="fld-head">
        <button type="button" className="fld-back" onClick={back} aria-label="Back">‹</button>
        <h1 className="fld-h1">{title}</h1>
        {sync}
      </div>
      {sub && <p className="fld-mut tdy-sub">{sub}</p>}
    </>
  );
}

function YNA({ v, set, two }: { v: V; set: (v: V) => void; two?: boolean }) {
  const opts: [Exclude<V, undefined>, string][] = two ? [["yes", "Yes"], ["no", "No"]] : [["yes", "Yes"], ["no", "No"], ["na", "N/A"]];
  return (
    <div className={`fld-yna${two ? " two" : ""}`}>
      {opts.map(([k, l]) => <button key={k} type="button" className={`${v === k ? "on " : ""}${k}`} onClick={() => set(v === k ? undefined : k)}>{l}</button>)}
    </div>
  );
}

/** A text box with a mic: speak instead of typing. (Demo: it fills in a sample.) */
function Dictate({ value, set, rows = 3, sample, placeholder }: { value: string; set: (v: string) => void; rows?: number; sample: string; placeholder?: string }) {
  const [listening, setListening] = useState(false);
  return (
    <div className="tdy-dict">
      <textarea rows={rows} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
      <button type="button" className={`tdy-mic${listening ? " on" : ""}`} aria-label="Speak instead of typing"
        onClick={() => { setListening(true); setTimeout(() => { set((value ? value + " " : "") + sample); setListening(false); }, 1400); }}>
        {listening ? "Listening…" : "🎤 Speak"}
      </button>
    </div>
  );
}

function CheckForm({ f, d, put, back, sync, last }: { f: FormRef; d: Answers; put: (k: string, v: unknown) => void; back: () => void; sync: React.ReactNode; last: string | null }) {
  const n = f.checks!.filter((_, i) => d[`q${i}`]).length;
  return (
    <div className="tdy">
      <Head title={f.title} back={back} sync={sync} sub={`${SITE} · Dec 10 · ${CSM} — filled in for you`} />
      {last && <button type="button" className="fld-big ghost tdy-sameform" onClick={() => f.checks!.forEach((_, i) => put(`q${i}`, "yes"))}>↺ Same as last time (all Yes) — then change what's different</button>}
      <div className="fld-card">
        {f.checks!.map((q, i) => (
          <div key={i} className="tdy-q">
            <span>{q}</span>
            <YNA v={d[`q${i}`] as V} set={(v) => put(`q${i}`, v)} />
            {d[`q${i}`] === "no" && <input className="fld-other" placeholder="What's wrong, and what was done?" value={String(d[`c${i}`] ?? "")} onChange={(e) => put(`c${i}`, e.target.value)} />}
          </div>
        ))}
        <div className="tdy-q"><span>Photos (optional)</span>
          <div className="tdy-photos">{Array.from({ length: Number(d.photos ?? 0) }, (_, i) => <i key={i}>📷</i>)}
            <button type="button" onClick={() => put("photos", Number(d.photos ?? 0) + 1)}>+ Photo</button></div>
        </div>
      </div>
      <p className="fld-mut tdy-center">{n} of {f.checks!.length} answered · no signature here — you sign once when you close out the day</p>
      <button type="button" className="fld-big" onClick={back}>Done for now</button>
    </div>
  );
}

function GridForm({ f, floors, d, put, back, sync, addFloor }: {
  f: FormRef; floors: number[]; d: Answers; put: (k: string, v: unknown) => void; back: () => void; sync: React.ReactNode; addFloor: (fl: number) => void;
}) {
  const [i, setI] = useState(0);
  const [adding, setAdding] = useState(false);
  const idx = Math.min(i, Math.max(0, floors.length - 1));
  const fl = floors[idx];
  const cols = f.id === "hnets" ? ["Clear of debris", "Liners in good shape"] : ["Installed per P.E. drawings", "No damaged netting"];
  const copyAbove = () => { const prev = floors[idx - 1]; ["a", "b", "c"].forEach((k) => put(`${fl}:${k}`, d[`${prev}:${k}`])); };
  return (
    <div className="tdy">
      <Head title={f.id === "hnets" ? "Horizontal Net Inspection" : "Vertical Net Inspection"} back={back} sync={sync} sub={`${SITE} · Dec 10 · one floor at a time`} />
      {!floors.length ? <p className="fld-info">No floors picked. Go back and pick floors under "What's happening today".</p> : (
        <>
          <div className="tdy-floornav">
            <button type="button" disabled={idx === 0} onClick={() => setI(idx - 1)} aria-label="Previous floor">‹</button>
            <div><b>Floor {fl}</b><small>{idx + 1} of {floors.length}{f.id === "hnets" && [4, 8, 12].includes(fl) ? " · from yesterday" : ""}</small></div>
            <button type="button" disabled={idx === floors.length - 1} onClick={() => setI(idx + 1)} aria-label="Next floor">›</button>
          </div>
          <div className="tdy-dots">{floors.map((x, j) => <span key={x} className={`${j === idx ? "on " : ""}${d[`${x}:a`] && d[`${x}:b`] ? "done" : ""}`} onClick={() => setI(j)}>{x}</span>)}</div>
          <div className="fld-card">
            {idx > 0 && <button type="button" className="fld-big ghost tdy-sameform" onClick={copyAbove}>⧉ Same as floor {floors[idx - 1]}</button>}
            {cols.map((c, k) => (
              <div key={c} className="tdy-q"><span>{c}</span>
                <YNA two v={d[`${fl}:${k === 0 ? "a" : "b"}`] as V} set={(v) => put(`${fl}:${k === 0 ? "a" : "b"}`, v)} /></div>
            ))}
            <div className="tdy-q"><span>Comments</span>
              <Dictate rows={2} value={String(d[`${fl}:c`] ?? "")} set={(v) => put(`${fl}:c`, v)} sample="Debris cleared at the east bay, liner patched." /></div>
          </div>
          {idx < floors.length - 1
            ? <button type="button" className="fld-big" onClick={() => setI(idx + 1)}>Next: floor {floors[idx + 1]} ›</button>
            : <button type="button" className="fld-big" onClick={back}>Done for now</button>}
        </>
      )}
      <button type="button" className="fld-link" onClick={() => setAdding(!adding)}>+ Add or remove a floor</button>
      {adding && <div className="fld-chips tdy-floors">{FLOORS.map((x) => <button key={x} type="button" className={floors.includes(x) ? "on" : ""} onClick={() => addFloor(x)}>{x}</button>)}</div>}
      <p className="fld-mut tdy-center">On an iPad or computer this is the full grid, every floor at once — and the PDF prints as a grid, like the paper form.</p>
    </div>
  );
}

function LogSection({ id, d, put, back, forms, status, sync }: {
  id: string; d: Answers; put: (k: string, v: unknown) => void; back: () => void; forms: FormRef[]; status: (f: FormRef) => string; sync: React.ReactNode;
}) {
  const s = LOG.find((x) => x.id === id)!;
  return (
    <div className="tdy">
      <Head title={s.title} back={back} sync={sync} sub={`CSM Daily Log · ${s.when}`} />
      <div className="fld-card">
        {id === "site" && (
          <>
            <p className="fld-info">Filled from yesterday's log and the job setup. Change only what's different.</p>
            {([["Weather", "weather", "from the forecast"], ["GC superintendent", "gc", "from the job"], ["Crew on site", "crew", "yesterday: 14"]] as const).map(([l, k, from]) => (
              <label key={k} className="fld-f"><span>{l} <i className="fld-mut">({from})</i></span><input value={String(d[k] ?? "")} onChange={(e) => put(k, e.target.value)} /></label>
            ))}
            <div className="tdy-q"><span>Was DOB on site?</span><YNA two v={d.dob as V} set={(v) => put("dob", v)} /></div>
            <button type="button" className="fld-big" onClick={() => { put("ok", true); back(); }}>✓ Looks right</button>
          </>
        )}
        {id === "toolbox" && (
          <>
            <div className="tdy-q"><span>Topic</span>
              <div className="fld-chips">{["Fall protection", "Housekeeping", "Pour day safety", "Cold weather", "Crane signals"].map((x) => (
                <button key={x} type="button" className={d.topic === x ? "on" : ""} onClick={() => put("topic", x)}>{x}</button>))}</div>
            </div>
            <label className="fld-f"><span>How many attended?</span><input inputMode="numeric" value={String(d.count ?? "")} onChange={(e) => put("count", e.target.value)} placeholder="14 — today's crew" /></label>
            <p className="fld-mut">Later (your phase 5): the crew signs in on this phone and the sign-in sheet joins the day's packet.</p>
            <button type="button" className="fld-big" onClick={back}>Done</button>
          </>
        )}
        {id === "inspections" && (
          <>
            <p className="fld-info">Nothing to answer — this is the paper log's section 9, ticked from today's forms.</p>
            {forms.filter((f) => f.kind !== "log").map((f) => <div key={f.id} className="tdy-insp"><span>{status(f) === "done" ? "☑" : "☐"}</span>{f.title}</div>)}
            {forms.length === 1 && <p className="fld-mut">No inspections called for yet.</p>}
          </>
        )}
        {id === "issues" && (
          <>
            <div className="tdy-q"><span>Was anything unsatisfactory today?</span><YNA two v={d.any as V} set={(v) => put("any", v)} /></div>
            {d.any === "yes" && <div className="tdy-q"><span>What, and what was done about it?</span>
              <Dictate value={String(d.what ?? "")} set={(v) => put("what", v)} sample="Missing toe board on L8 north side, replaced by 10 AM." /></div>}
            <button type="button" className="fld-big" onClick={back}>Done</button>
          </>
        )}
        {id === "notes" && (
          <>
            <div className="tdy-q"><span>What happened on site today?</span>
              <Dictate rows={5} value={String(d.text ?? "")} set={(v) => put("text", v)} placeholder="Tap Speak and talk, or type"
                sample="Poured the L9 slab, 210 yards, finished 1:30 PM. Stripped L7 east. No incidents." /></div>
            <button type="button" className="fld-big" onClick={back}>Done</button>
          </>
        )}
      </div>
    </div>
  );
}

function CloseOut({ forms, status, back, done, open }: {
  forms: FormRef[]; status: (f: FormRef) => string; back: () => void; done: () => void; open: (id: string) => void;
}) {
  const [png, setPng] = useState<string | null>(null);
  const openOnes = forms.filter((f) => status(f) !== "done");
  return (
    <div className="tdy">
      <Head title="Close out the day" back={back} sync={null} sub={`${SITE} · Wednesday, December 10`} />
      <div className="fld-card">
        {forms.map((f) => {
          const st = status(f);
          return (
            <div key={f.id} className={`tdy-closerow ${st}`}>
              <span className="tdy-tick" aria-hidden>{st === "done" ? "✓" : ""}</span>
              <b>{f.title}</b>
              {st === "done" ? <span className="tdy-chip done">Done</span>
                : <button type="button" className="tdy-chip new" onClick={() => open(f.kind === "log" ? "log:notes" : f.id)}>Finish ›</button>}
            </div>
          );
        })}
      </div>
      {openOnes.length > 0 && (
        <p className="fld-alert">{openOnes.length} form{openOnes.length > 1 ? "s are" : " is"} not finished. <i>Your call (open question 3): must every form be finished, or can the day close with them marked "not finished"? This mock lets it close.</i></p>
      )}
      <div className="fld-card tdy-sign">
        <h2>Sign once for the whole day</h2>
        <label className="fld-f"><span>Your name</span><input defaultValue={CSM} /></label>
        <div className="fld-attest"><p>I completed the forms listed above today, on this site, and what they record is true.</p></div>
        <SignPad onChange={setPng} hint="Sign here with your finger" />
        <button type="button" className="fld-big" disabled={!png} onClick={done}>Sign &amp; close the day</button>
        <p className="fld-mut">Your one signature goes on every form in the packet.</p>
      </div>
    </div>
  );
}

function Packet({ forms, status, reopen }: { forms: FormRef[]; status: (f: FormRef) => string; reopen: () => void }) {
  return (
    <div className="tdy">
      <div className="tdy-donehero">
        <span aria-hidden>✓</span>
        <h1>Day closed</h1>
        <p>{SITE} · Wed Dec 10 · 4:52 PM</p>
      </div>
      <div className="fld-card">
        <h2>Today's packet</h2>
        <div className="tdy-pdf combined">📄 <b>Dec 10 — {SITE} — full day.pdf</b><small>All {forms.length} forms in one PDF</small></div>
        {forms.map((f) => (
          <div key={f.id} className="tdy-pdf">📄 <b>{f.title}.pdf</b><small>{status(f) === "done" ? "Signed" : "Signed · marked not finished"}</small></div>
        ))}
        <p className="fld-ok">Filed in the job's Drive folder under Dec 10, and sent to the office.</p>
      </div>
      <div className="tdy-share">
        <button type="button" className="fld-big">WhatsApp</button>
        <button type="button" className="fld-big ghost">Email</button>
        <button type="button" className="fld-big ghost">Print</button>
      </div>
      <p className="fld-mut tdy-center">Share uses the phone's own share sheet — pick the GC's group, the office, anyone.</p>
      <button type="button" className="fld-link" onClick={reopen}>Reopen the day (makes a new revision; this one is kept)</button>
    </div>
  );
}
