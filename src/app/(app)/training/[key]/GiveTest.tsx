"use client";

import { useState } from "react";
import { EmployeePicker, type Employee } from "@/app/EmployeePicker";
import { useT } from "@/app/I18n";
import { TrainingTest } from "@/app/TrainingTest";
import type { FieldLang } from "@/lib/fieldI18n";
import type { Training } from "@/lib/training";
import { startTraining, submitTraining } from "../actions";

/**
 * The hand-over: the CSM picks the worker from HR's list (the job's crew first,
 * the six-digit ID — the accident report's picker) or types a name, then hands
 * the phone over. Opening the test starts the video clock.
 */
export function GiveTest({ trainingKey, siteId, siteName, lang }: { trainingKey: string; siteId: string; siteName: string; lang: FieldLang }) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [pick, setPick] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<{ attempt: string; training: Training } | null>(null);
  const [round, setRound] = useState(0);
  // The site is optional (her ask, 30 Nov): this site, or general training with no site.
  const [forSite, setForSite] = useState(true);

  const handOver = async () => {
    if (!name.trim()) { setErr(t.trPickFirst); return; }
    setBusy(true); setErr(null);
    const r = await startTraining(trainingKey, forSite);
    setBusy(false);
    if (!r.ok || !r.attempt || !r.training) { setErr(r.error ?? "That didn't open."); return; }
    setOpen({ attempt: r.attempt, training: r.training });
    window.scrollTo({ top: 0 });
  };

  if (open) {
    return (
      <TrainingTest key={round} training={open.training} startLang={lang} who={name.trim()}
        submit={(x) => submitTraining({ attempt: open.attempt, name: name.trim(), employeeId: pick?.id ?? null,
          employeeNo: pick?.employee_no ?? "", lang: x.lang, answers: x.answers })}
        certHref={(id) => `/training/people/${id}/certificate`}
        onNext={() => { setOpen(null); setName(""); setPick(null); setRound((n) => n + 1); window.scrollTo({ top: 0 }); }} />
    );
  }

  return (
    <div className="fld-form">
      <EmployeePicker projectId={siteId} name={name} pickedNo={pick?.employee_no ?? (pick ? "—" : null)}
        label={t.trWho} onType={(v) => { setName(v); setPick(null); }} onPick={(e) => { setPick(e); if (e) setName(e.name); }} />
      <div className="fld-f"><span>{t.trRecordFor}</span>
        <div className="fld-seg">
          <button type="button" className={forSite ? "on" : ""} onClick={() => setForSite(true)}>{siteName}</button>
          <button type="button" className={!forSite ? "on" : ""} onClick={() => setForSite(false)}>{t.trNoSite}</button>
        </div>
        {!forSite && <small className="fld-mut">{t.trNoSiteHelp}</small>}
      </div>
      {err && <div className="fld-alert">{err}</div>}
      <button type="button" className="fld-big" disabled={busy || !name.trim()} onClick={handOver}>
        {busy ? t.trOpening : name.trim() ? t.trHandOver(name.trim()) : t.trPickFirst}
      </button>
    </div>
  );
}
