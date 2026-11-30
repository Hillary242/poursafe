"use client";

import { useState } from "react";
import { TrainingTest } from "@/app/TrainingTest";
import { FIELD_DICT, type FieldLang } from "@/lib/fieldI18n";
import type { Training } from "@/lib/training";
import { crewLookup, crewSubmit } from "./actions";

/**
 * The test on a worker's own phone (her ask, 30 Nov): they type the LAST 4 of
 * their employee ID, their full name pops up, and
 * they tap it — or "Not me". No ID: they type their name instead.
 */
export function CrewTest({ token, attempt, training, lang }: { token: string; attempt: string; training: Training; lang: FieldLang }) {
  const [mode, setMode] = useState<"id" | "name">("id");
  const [digits, setDigits] = useState("");
  const [hits, setHits] = useState<{ id: string; name: string }[] | null>(null);
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const find = async () => {
    setBusy(true); setErr(null); setHits(null);
    const r = await crewLookup({ attempt, last4: digits });
    setBusy(false);
    if (!r.ok) { setErr(r.error ?? "That didn't work."); return; }
    setHits(r.hits ?? []);
  };
  const notMe = () => { setMe(null); setHits(null); setDigits(""); };
  const ready = mode === "id" ? !!me : typed.trim().length > 1;

  const identity = (l: FieldLang) => {
    const t = FIELD_DICT[l];
    return (
      <div className="fld-card fld-trname">
        {mode === "id" && me && (
          <div className="fld-trme">
            <span className="fld-trme-ok">✓ <b>{me.name}</b></span>
            <button type="button" className="fld-link" onClick={notMe}>{t.idNotMe}</button>
          </div>
        )}
        {mode === "id" && !me && (
          <>
            <label className="fld-f"><span>{t.idLast4}</span>
              <input className="fld-tr4" value={digits} inputMode="numeric" autoComplete="off" maxLength={4}
                onChange={(e) => { setDigits(e.target.value.replace(/\D/g, "").slice(0, 4)); setHits(null); setErr(null); }}
                onKeyDown={(e) => { if (e.key === "Enter" && digits.length === 4) find(); }} /></label>
            <button type="button" className="fld-big" disabled={busy || digits.length !== 4} onClick={find}>
              {busy ? t.idFinding : t.idFind}</button>
            {hits && hits.length > 0 && (
              <div className="fld-trhits">
                <p className="fld-mut">{t.idIsThisYou}</p>
                {hits.map((h) => (
                  <button key={h.id} type="button" className="fld-trhit" onClick={() => setMe(h)}>
                    <b>{h.name}</b><span>{t.idThatsMe} ›</span>
                  </button>
                ))}
                <button type="button" className="fld-link" onClick={notMe}>{t.idNotMe}</button>
              </div>
            )}
            {hits && hits.length === 0 && <p className="fld-alert">{t.idNoneFound}</p>}
            {err && <p className="fld-alert">{err}</p>}
            <button type="button" className="fld-link" onClick={() => { setMode("name"); setErr(null); }}>{t.idNoId}</button>
          </>
        )}
        {mode === "name" && (
          <>
            <label className="fld-f"><span>{t.idYourName}</span>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="name" /></label>
            <button type="button" className="fld-link" onClick={() => setMode("id")}>{t.idUseId}</button>
          </>
        )}
      </div>
    );
  };

  return (
    <TrainingTest training={training} startLang={lang}
      who={mode === "id" ? me?.name : typed.trim() || undefined}
      identity={identity} identityReady={ready}
      submit={(x) => crewSubmit({ attempt, name: mode === "name" ? typed.trim() : "", employeeId: mode === "id" ? me?.id ?? null : null,
        lang: x.lang, answers: x.answers })}
      certHref={(id) => `/t/${token}/certificate/${id}`}
      onNext={() => window.location.reload()} />
  );
}
