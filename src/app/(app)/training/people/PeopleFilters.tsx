"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useT } from "@/app/I18n";

type Opt = { id: string; label: string };

/**
 * People trained's filters (her ask, 1 Dec: the old chips were confusing).
 * Everyone shows by default; then Training and Sites, each a drop-down list
 * with tick boxes (PourSafe's own list, like the site picker — not the phone's
 * dropdown), and All / Passed / Not passed. Each choice lives in the address,
 * so Back and a shared link keep it.
 */
export function PeopleFilters({ trainings, sites }: { trainings: Opt[]; sites: Opt[] }) {
  const { t } = useT();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const list = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  const go = (k: string, v: string | null) => {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v); else p.delete(k);
    router.replace(`${path}${p.toString() ? `?${p}` : ""}`, { scroll: false });
  };
  const res = sp.get("r") ?? "";

  return (
    <div className="fld-pfilters">
      <div className="fld-pfilters-row">
        {trainings.length > 1 && (
          <MultiPick label={t.trFilterTraining} all={t.trAllTrainings} opts={trainings} picked={list("k")}
            onApply={(ids) => go("k", ids.join(",") || null)} />
        )}
        <MultiPick label={t.trFilterSites} all={t.trAllSites} opts={sites} picked={list("s")}
          onApply={(ids) => go("s", ids.join(",") || null)} />
      </div>
      <div className="fld-seg three fld-pfilters-res">
        {([["", t.trResAll], ["passed", t.trPassed], ["failed", t.trFailed]] as const).map(([v, l]) => (
          <button key={v} type="button" className={res === v ? "on" : ""} onClick={() => go("r", v || null)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

/** A button that opens a list of tick boxes; the choice applies when the list closes. */
function MultiPick({ label, all, opts, picked, onApply }: {
  label: string; all: string; opts: Opt[]; picked: string[]; onApply: (ids: string[]) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set(picked));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) setSel(new Set(picked)); }, [open, picked.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = (apply: boolean) => {
    setOpen(false);
    if (apply) onApply(opts.map((o) => o.id).filter((id) => sel.has(id)));
  };
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(true); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  });
  const names = opts.filter((o) => picked.includes(o.id)).map((o) => o.label);
  const shown = names.length === 0 ? all : names.length === 1 ? names[0] : t.trNSelected(names.length);
  return (
    <div className="fld-mpick" ref={box}>
      <button type="button" className={`fld-mpick-btn${names.length ? " on" : ""}`} aria-expanded={open} onClick={() => (open ? close(true) : setOpen(true))}>
        <span>{label}</span><b>{shown}</b><i aria-hidden>{open ? "▴" : "▾"}</i>
      </button>
      {open && (
        <div className="fld-mpick-list" role="listbox" aria-multiselectable="true" aria-label={label}>
          {opts.map((o) => (
            <label key={o.id} className={`fld-mpick-opt${sel.has(o.id) ? " on" : ""}`}>
              <input type="checkbox" checked={sel.has(o.id)}
                onChange={(e) => setSel((s) => { const n = new Set(s); e.target.checked ? n.add(o.id) : n.delete(o.id); return n; })} />
              <span>{o.label}</span>
            </label>
          ))}
          <div className="fld-mpick-foot">
            <button type="button" className="fld-link" onClick={() => setSel(new Set())}>{t.trClear}</button>
            <button type="button" className="fld-big" onClick={() => close(true)}>{t.trDoneBtn}</button>
          </div>
        </div>
      )}
    </div>
  );
}
