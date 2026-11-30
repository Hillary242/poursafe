"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmployeePicker, type Employee } from "@/app/EmployeePicker";
import { useT } from "@/app/I18n";
import { setResultPerson } from "../../actions";

/**
 * CHANGE PERSON (her ask, 30 Nov: "allowing a supervisor to change it"): when
 * a worker tapped the wrong name, or typed one, a supervisor puts the result on
 * the right person — picked from HR's list, or typed. The database keeps the
 * name it had before and who changed it, and decides who may (0280).
 */
export function ChangePerson({ resultId, projectId }: { resultId: string; projectId: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pick, setPick] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!open) return <button type="button" className="fld-link" onClick={() => setOpen(true)}>{t.idChange}</button>;
  return (
    <div className="fld-card fld-trchange">
      <p className="fld-mut">{t.idChangeHelp}</p>
      <EmployeePicker projectId={projectId} name={name} pickedNo={pick?.employee_no ?? (pick ? "—" : null)}
        label={t.trWho} onType={(v) => { setName(v); setPick(null); }} onPick={(e) => { setPick(e); if (e) setName(e.name); }} />
      {err && <div className="fld-alert">{err}</div>}
      <button type="button" className="fld-big" disabled={busy || !name.trim()} onClick={async () => {
        setBusy(true); setErr(null);
        const r = await setResultPerson({ resultId, employeeId: pick?.id ?? null, name: name.trim() });
        setBusy(false);
        if (!r.ok) { setErr(r.error ?? "That didn't save."); return; }
        setOpen(false); router.refresh();
      }}>{t.idSave}</button>
      <button type="button" className="fld-link" onClick={() => setOpen(false)}>{t.idCancel}</button>
    </div>
  );
}
