"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MAX_PHOTOS, PHOTOS_ID, POUR_SECTION, formDef, progress, type Answers, type FormPhoto, type Item } from "@/lib/forms";
import { createClient } from "@/lib/supabase/client";
import { saveForm, submitForm } from "../actions";
import { SignPad } from "@/app/SignPad";
import { PdfPages } from "@/app/PdfPages";
import { LOCALE, useT } from "@/app/I18n";
import type { FieldDict } from "@/lib/fieldI18n";

type Form = {
  id: string; project_id: string; form_key: string; form_date: string; status: string; answers: Answers; filled_name: string | null;
  sig_png: string | null; sig_name: string | null; sig_at: string | null; drive_status: string | null; drive_url: string | null;
};

/**
 * A DAILY FORM on the phone (0268). The paper form's sections as cards — tap
 * one open, answer, move on. Everything saves as it goes ("Saved ✓"); at the
 * end the CSM prints their name and signs, and the form becomes a PDF in the
 * job's Drive folder. A signed form is read-only.
 */
export function FormEditor({ form, mine, site, autoTicks, pdfUrl }: {
  form: Form; mine: boolean; site: string; autoTicks: string[]; pdfUrl: string | null;
}) {
  const def = formDef(form.form_key)!;
  const router = useRouter();
  const { t, lang } = useT();
  const editable = mine && form.status === "draft";
  const [a, setA] = useState<Answers>(() => {
    // Section 9 of the Daily Log: today's filed inspections, ticked already.
    if (form.form_key !== "daily_log" || !autoTicks.length) return form.answers;
    const cur = new Set(Array.isArray(form.answers["9"]) ? (form.answers["9"] as string[]) : []);
    autoTicks.forEach((x) => cur.add(x));
    return { ...form.answers, "9": [...cur] };
  });
  const [date, setDate] = useState(form.form_date);
  const [open, setOpen] = useState<string | null>(def.sections[0]?.id ?? null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const [png, setPng] = useState<string | null>(null);
  const [name, setName] = useState(String(form.answers.csm_name ?? form.filled_name ?? ""));
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ a, date });
  latest.current = { a, date };

  // Saved as they go: a beat after the last change.
  const queue = () => {
    if (!editable) return;
    if (timer.current) clearTimeout(timer.current);
    setState("saving");
    timer.current = setTimeout(async () => {
      const r = await saveForm({ id: form.id, answers: latest.current.a, date: latest.current.date });
      setState(r.ok ? "saved" : "error");
      if (!r.ok) setErr(r.error ?? null); else setErr(null);
    }, 700);
  };
  useEffect(() => { if (state === "saved") { const h = setTimeout(() => setState("idle"), 1600); return () => clearTimeout(h); } }, [state]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // Opening a section folds the one above it shut, which moved the new one up
  // under your thumb mid-way down. Bring its top into view, under the header
  // and the section chips (15 Nov). Measured, not guessed: a long site name
  // makes the header taller.
  const tapped = useRef(false);
  const headH = () => (document.querySelector(".fld-top") as HTMLElement | null)?.offsetHeight ?? 0;
  useEffect(() => {
    const put = () => document.documentElement.style.setProperty("--fld-head", `${headH()}px`);
    put();
    window.addEventListener("resize", put);
    return () => window.removeEventListener("resize", put);
  }, []);
  useEffect(() => {
    if (!tapped.current || !open) return;
    tapped.current = false;
    const el = document.getElementById(`fsec-${open}`);
    if (!el) return;
    const nav = (document.querySelector(".fld-secnav") as HTMLElement | null)?.offsetHeight ?? 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - headH() - nav - 8 });
    // Keep the chip for this section in view in the chip row.
    document.getElementById(`fchip-${open}`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [open]);
  /** Open a section and go to its top — from a chip, or "Next". */
  const goTo = (id: string) => { tapped.current = true; setOpen(id); };
  const set = (id: string, v: unknown) => { setA((x) => ({ ...x, [id]: v })); queue(); };

  const submit = async () => {
    if (!png) return;
    if (timer.current) clearTimeout(timer.current);
    setBusy(true); setErr(null);
    const r = await submitForm({ id: form.id, answers: { ...a, csm_name: a.csm_name ?? name }, png, name });
    setBusy(false);
    if (!r.ok) { setErr(r.error ?? "That didn't submit."); return; }
    setSigning(false);
    router.refresh();
  };

  /**
   * "Are you pouring concrete today?" (her ask, 15 Nov) sets the concrete
   * section in one tap: No answers it N/A throughout; Yes clears it to be
   * answered fresh and goes there.
   */
  const pourItems = def.sections.find((x) => x.id === POUR_SECTION)?.items ?? [];
  const setPour = (yes: boolean) => {
    setA((x) => {
      const n: Answers = { ...x, pour_today: yes };
      for (const it of pourItems) {
        if (it.kind === "yna") n[it.id] = yes ? null : "na";
        else if (it.kind === "number") n[it.id] = yes ? "" : "0";
      }
      return n;
    });
    queue();
    if (yes) goTo(POUR_SECTION);
  };
  const p = progress(def, a);
  const asPdf = form.status === "submitted" && !!pdfUrl;
  const loc = LOCALE[lang];
  return (
    <>
      <div className="fld-head">
        <Link href="/forms" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{def.short}</h1>
        <span className={`fld-st ${form.status === "submitted" ? "reviewed" : "draft"}`}>{form.status === "submitted" ? t.formSubmitted : t.formDraft}</span>
      </div>
      <p className="fld-mut fld-form-title">{def.title}</p>
      <div className="fld-form-meta">
        <label className="fld-f">
          <span>{t.formDate}</span>
          {editable ? <input type="date" value={date} onChange={(e) => { setDate(e.target.value); queue(); }} /> : <b>{form.form_date}</b>}
        </label>
        <div className="fld-f fld-ro"><span>{t.formProject}</span><b>{site}</b></div>
      </div>
      {editable && p.total > 0 && <p className="fld-mut fld-progress">{t.formProgress(p.done, p.total)}</p>}

      {/* Today, first: what changes the rest of the log (15 Nov). */}
      {editable && form.form_key === "daily_log" && (
        <div className="fld-card fld-today">
          {typeof a.__from === "string" && <p className="fld-info fld-today-from">{t.formFromNote(new Date(`${a.__from as string}T12:00:00`).toLocaleDateString(loc, { month: "short", day: "numeric" }))}</p>}
          <div className="fld-qrow">
            <span className="fld-q">{t.formPourQ}</span>
            <div className="fld-yna two">
              <button type="button" className={`${a.pour_today === true ? "on " : ""}yes`} onClick={() => setPour(true)}>{t.yes}</button>
              <button type="button" className={`${a.pour_today === false ? "on " : ""}na`} onClick={() => setPour(false)}>{t.no}</button>
            </div>
            {a.pour_today === false && <small className="fld-mut">{t.formPourNo}</small>}
            {a.pour_today === true && <small className="fld-mut">{t.formPourYes}</small>}
          </div>
        </div>
      )}

      {/* The sections at a glance, always under the header: tap to go there.
          Green when every question is answered, half when started. */}
      {/* Signed: the form IS its PDF (her ask, 15 Nov) — a past day's, or anyone's
          for a Safety Director. The questions are only for filling it in. */}

      {!asPdf && def.sections.length > 1 && (
        <nav className="fld-secnav" aria-label={t.formSections}>
          {(state === "saving" || state === "saved") && (
            <span className={`fld-savestate${state === "saving" ? " busy" : ""}`} role="status">{state === "saving" ? t.savingDots : t.saved}</span>
          )}
          {def.sections.map((s) => {
            const sp = progress({ ...def, sections: [s] }, a);
            const num = s.title.match(/^\d+/)?.[0];
            const state = sp.total === 0 ? "" : sp.done === sp.total ? " done" : sp.done > 0 ? " part" : "";
            return (
              <button key={s.id} id={`fchip-${s.id}`} type="button" title={s.title}
                className={`fld-secchip${state}${open === s.id ? " on" : ""}${num ? " num" : ""}`} onClick={() => goTo(s.id)}>
                {num ?? s.title}
              </button>
            );
          })}
        </nav>
      )}

      {form.status === "submitted" && (
        <div className="fld-ok">
          {t.formSignedBy(form.sig_name ?? "", form.sig_at ? new Date(form.sig_at).toLocaleString(loc, { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "")}
          {pdfUrl && <> · <a href={pdfUrl} target="_blank" rel="noreferrer">{t.formOpenPdf}</a></>}
          <br /><small>{form.drive_status === "filed" ? t.inDrive : form.drive_status === "no_folder" ? t.formNoFolder : form.drive_status === "failed" ? t.formDriveFailed : t.sending}</small>
        </div>
      )}

      {asPdf && <PdfPages url={pdfUrl!} loadingText={t.formPdfLoading} failText={t.formPdfFailed} />}

      {!asPdf && def.sections.map((s) => {
        const sp = progress({ ...def, sections: [s] }, a);
        const isOpen = open === s.id;
        return (
          <section key={s.id} id={`fsec-${s.id}`} className={`fld-fsec${isOpen ? " open" : ""}`}>
            <button type="button" className="fld-fsec-h" onClick={() => { tapped.current = true; setOpen(isOpen ? null : s.id); }} aria-expanded={isOpen}>
              <b>{s.title}</b>
              {sp.total > 0 && <span className={`fld-fsec-n${sp.done === sp.total ? " done" : ""}`}>{sp.done}/{sp.total}</span>}
              <i aria-hidden>{isOpen ? "▴" : "▾"}</i>
            </button>
            {isOpen && (
              <div className="fld-fsec-b">
                {s.note && <p className="fld-mut fld-help">{s.note}</p>}
                {s.items.map((it) => it.kind === "photos"
                  ? <FormPhotos key={it.id} folder={`${form.project_id}/${form.id}/`} a={a} set={set} ro={!editable} t={t} />
                  : <Field key={it.id} it={it} a={a} set={set} ro={!editable} t={t} />)}
                {(() => {
                  const i = def.sections.findIndex((x) => x.id === s.id);
                  const next = def.sections[i + 1];
                  return next
                    ? <button type="button" className="fld-big ghost fld-nextsec" onClick={() => goTo(next.id)}>{t.formNext(next.title)} ›</button>
                    : editable && <button type="button" className="fld-big ghost fld-nextsec" onClick={() => { setOpen(null); setSigning(true); setTimeout(() => document.querySelector(".fld-formsign")?.scrollIntoView({ block: "start" }), 50); }}>{t.formSignSubmit} ›</button>;
                })()}
              </div>
            )}
          </section>
        );
      })}

      {err && <div className="fld-alert">{err}</div>}
      {editable && !signing && (
        <div className="fld-formend">
          <button className="fld-big" onClick={() => setSigning(true)}>{t.formSignSubmit}</button>
        </div>
      )}
      {editable && signing && (
        <div className="fld-card fld-formsign">
          <h2>{t.formSignTitle}</h2>
          {p.done < p.total && <p className="fld-info">{t.formUnanswered(p.total - p.done)}</p>}
          <label className="fld-f"><span>{t.yourName}</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
          <div className="fld-attest"><p>{def.attest}</p></div>
          <SignPad onChange={setPng} hint={t.signHere} clearLabel={t.clear} />
          <button className="fld-big" disabled={!png || !name.trim() || busy} onClick={submit}>{busy ? t.saving : t.formSubmit}</button>
          <button className="fld-link" disabled={busy} onClick={() => setSigning(false)}>{t.back}</button>
        </div>
      )}

    </>
  );
}

/* ---------------------------------------------------------------------- */

/**
 * Shrink a photo to a JPEG no wider or taller than 1600px before it goes up:
 * quick on a site's signal, small in the PDF, and an iPhone's HEIC comes out
 * as a JPEG the PDF can print. If the phone can't draw it, it goes up as is.
 */
async function shrink(file: File): Promise<Blob> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    URL.revokeObjectURL(url);
    const sc = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return out ?? file;
  } catch { return file; }
}

/**
 * PHOTOS on a daily form (Filipe's and Ed's ask, 3 Dec): take one or pick from
 * the library. Each goes straight to the form's private folder in storage;
 * the form keeps the list and prints them at the end of the signed PDF.
 */
function FormPhotos({ folder, a, set, ro, t }: {
  folder: string; a: Answers; set: (id: string, v: unknown) => void; ro: boolean; t: FieldDict;
}) {
  const list = (Array.isArray(a[PHOTOS_ID]) ? a[PHOTOS_ID] : []) as FormPhoto[];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cam = useRef<HTMLInputElement>(null);
  const lib = useRef<HTMLInputElement>(null);
  const key = list.map((p) => p.path).join("|");
  useEffect(() => {
    const need = list.map((p) => p.path).filter((p) => !urls[p]);
    if (!need.length) return;
    createClient().storage.from("poursafe-forms").createSignedUrls(need, 3600).then(({ data }) => {
      const add: Record<string, string> = {};
      for (const d of data ?? []) if (d.path && d.signedUrl) add[d.path] = d.signedUrl;
      setUrls((u) => ({ ...u, ...add }));
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(null);
    let cur = list;
    const todo = Array.from(files).slice(0, Math.max(0, MAX_PHOTOS - cur.length));
    if (todo.length < files.length) setErr(t.formPhotosMax(MAX_PHOTOS));
    for (let i = 0; i < todo.length; i++) {
      setProgress(todo.length > 1 ? t.uploadingN(i + 1, todo.length) : t.uploading);
      const blob = await shrink(todo[i]);
      const jpg = blob.type === "image/jpeg";
      const path = `${folder}${crypto.randomUUID()}.${jpg ? "jpg" : (todo[i].name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      const { error } = await createClient().storage.from("poursafe-forms").upload(path, blob, { contentType: blob.type || "image/jpeg" });
      if (error) { setErr(`${t.formPhotoFailed}: ${error.message}`); break; }
      cur = [...cur, { path, name: todo[i].name || `photo-${cur.length + 1}.jpg` }];
      set(PHOTOS_ID, cur);
    }
    setProgress(null);
  };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const l = e.target.files; add(l); e.target.value = ""; };

  return (
    <div className="fld-qrow fld-fphotos">
      <div className="fld-photos">
        {list.map((p, i) => (
          <span key={p.path} className="fld-photo">
            {urls[p.path] ? <img src={urls[p.path]} alt={p.name} /> : <i>📷</i>}
            <small>{i + 1}</small>
            {!ro && <button type="button" className="fld-photo-x" aria-label={t.formRemoveRow}
              onClick={() => set(PHOTOS_ID, list.filter((x) => x.path !== p.path))}>✕</button>}
          </span>
        ))}
        {list.length === 0 && <p className="fld-mut">{t.noneYet}</p>}
      </div>
      {err && <div className="fld-alert">{err}</div>}
      {!ro && (
        <div className="fld-photo-btns">
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <input ref={lib} type="file" accept="image/*" multiple hidden onChange={pick} />
          <button type="button" className="fld-big" disabled={!!progress || list.length >= MAX_PHOTOS} onClick={() => cam.current?.click()}>
            📷 {progress ?? t.takePhotoCam}
          </button>
          <button type="button" className="fld-big ghost" disabled={!!progress || list.length >= MAX_PHOTOS} onClick={() => lib.current?.click()}>
            🖼 {t.chooseLibrary}
          </button>
        </div>
      )}
    </div>
  );
}

function Field({ it, a, set, ro, t }: { it: Item; a: Answers; set: (id: string, v: unknown) => void; ro: boolean; t: FieldDict }) {
  const v = a[it.id];
  const label = (
    <span className="fld-q">
      {"no" in it && it.no && <em>{it.no}</em>}
      {it.label}
      {"help" in it && it.help && <small>{it.help}</small>}
    </span>
  );
  switch (it.kind) {
    case "info":
      return <div className="fld-qrow fld-qinfo">{label}{it.note && <b>{it.note}</b>}</div>;
    case "yna": case "yn": {
      const opts: [string, string][] = it.kind === "yna" ? [["yes", t.yes], ["no", t.no], ["na", "N/A"]] : [["yes", t.yes], ["no", t.no]];
      return (
        <div className="fld-qrow">
          {label}
          <div className={`fld-yna${it.kind === "yn" ? " two" : ""}`}>
            {opts.map(([k, l]) => (
              <button key={k} type="button" disabled={ro} className={`${v === k ? "on" : ""} ${k}`}
                onClick={() => set(it.id, v === k ? null : k)}>{l}</button>
            ))}
          </div>
        </div>
      );
    }
    case "text": case "number": case "date": case "time":
      return (
        <label className="fld-f fld-qrow">
          {label}
          <input type={it.kind === "text" ? "text" : it.kind} inputMode={it.kind === "number" ? "decimal" : undefined}
            value={String(v ?? "")} disabled={ro} placeholder={it.kind === "text" ? it.placeholder : undefined}
            onChange={(e) => set(it.id, e.target.value)} />
        </label>
      );
    case "long":
      return <label className="fld-f fld-qrow">{label}<textarea rows={3} value={String(v ?? "")} disabled={ro} onChange={(e) => set(it.id, e.target.value)} /></label>;
    case "checks": {
      const list = Array.isArray(v) ? (v as string[]) : [];
      const toggle = (o: string) => set(it.id, list.includes(o) ? list.filter((x) => x !== o) : [...list, o]);
      return (
        <div className="fld-qrow">
          {label}
          <div className="fld-chips">
            {it.options.map((o) => <button key={o} type="button" disabled={ro} className={list.includes(o) ? "on" : ""} onClick={() => toggle(o)}>{o}</button>)}
          </div>
          {it.other && (
            <input className="fld-other" placeholder={t.formOther} value={String(a[`${it.id}__other`] ?? "")} disabled={ro}
              onChange={(e) => set(`${it.id}__other`, e.target.value)} />
          )}
        </div>
      );
    }
    case "net": {
      const n = (v ?? {}) as { v?: string; time?: string; comment?: string; corrected?: boolean };
      const put = (patch: Partial<typeof n>) => set(it.id, { ...n, ...patch });
      return (
        <div className="fld-qrow fld-net">
          {label}
          <div className="fld-yna two">
            {([["yes", t.yes], ["no", t.no]] as const).map(([k, l]) => (
              <button key={k} type="button" disabled={ro} className={`${n.v === k ? "on" : ""} ${k}`} onClick={() => put({ v: n.v === k ? undefined : k })}>{l}</button>
            ))}
          </div>
          <div className="fld-net-more">
            <input type="time" value={n.time ?? ""} disabled={ro} aria-label={t.formTime} onChange={(e) => put({ time: e.target.value })} />
            <input value={n.comment ?? ""} placeholder={t.formComments} disabled={ro} onChange={(e) => put({ comment: e.target.value })} />
            <label className="fld-net-fix"><input type="checkbox" checked={!!n.corrected} disabled={ro} onChange={(e) => put({ corrected: e.target.checked })} />{t.formCorrected}</label>
          </div>
        </div>
      );
    }
    case "person":
      return (
        <label className="fld-f fld-qrow">{label}
          <input value={String(v ?? "")} disabled={ro} onChange={(e) => set(it.id, e.target.value)} />
        </label>
      );
    case "rows": {
      const rows = Array.isArray(v) ? (v as Answers[]) : [];
      const put = (i: number, id: string, val: unknown) => set(it.id, rows.map((r, j) => (j === i ? { ...r, [id]: val } : r)));
      return (
        <div className="fld-qrows">
          {rows.map((r, i) => (
            <div key={i} className="fld-qrows-row">
              <div className="fld-qrows-h"><b>{it.rowLabel} {i + 1}</b>
                {!ro && <button type="button" className="fld-link danger" onClick={() => set(it.id, rows.filter((_, j) => j !== i))}>{t.formRemoveRow}</button>}
              </div>
              {it.fields.map((f) => <Field key={f.id} it={f} a={r} set={(id, val) => put(i, id, val)} ro={ro} t={t} />)}
            </div>
          ))}
          {!ro && <button type="button" className="fld-big ghost" onClick={() => set(it.id, [...rows, {}])}>+ {it.addLabel}</button>}
          {ro && rows.length === 0 && <p className="fld-mut">—</p>}
        </div>
      );
    }
  }
}
