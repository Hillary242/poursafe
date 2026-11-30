"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/app/I18n";
import { closeLink, makeLink } from "../../actions";

/** One open link per kind is enough: for this site, and one with no site (her ask, 30 Nov). */
export function MakeLink({ trainingKey, siteName, hasSite, hasNoSite }: { trainingKey: string; siteName: string; hasSite: boolean; hasNoSite: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState<"site" | "none" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const make = async (forSite: boolean) => {
    setBusy(forSite ? "site" : "none"); setErr(null);
    const r = await makeLink(trainingKey, forSite);
    setBusy(null);
    if (!r.ok) setErr(r.error ?? "That didn't work."); else router.refresh();
  };
  if (hasSite && hasNoSite) return null;
  return (
    <>
      {!hasSite && <button type="button" className="fld-big" disabled={!!busy} onClick={() => make(true)}>
        {busy === "site" ? t.trLinkMaking : t.trLinkMake}</button>}
      {!hasNoSite && <button type="button" className="fld-big ghost" disabled={!!busy} onClick={() => make(false)}>
        {busy === "none" ? t.trLinkMaking : t.trLinkMakeNoSite}</button>}
      {err && <div className="fld-alert">{err}</div>}
    </>
  );
}

/** Copy / share the link, or close it so it stops taking answers. */
export function LinkTools({ id, url, trainingKey, title }: { id: string; url: string; trainingKey: string; title: string }) {
  const { t } = useT();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  // Known only on the phone, after it loads (the server can't tell).
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(!!navigator.share), []);
  return (
    <div className="fld-trlink-tools">
      <button type="button" className="fld-big ghost" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
      }}>{copied ? t.trLinkCopied : t.trLinkCopy}</button>
      {canShare && (
        <button type="button" className="fld-big ghost" onClick={() => navigator.share({ title, url }).catch(() => {})}>{t.trLinkShare}</button>
      )}
      <button type="button" className="fld-link danger" disabled={busy} onClick={async () => {
        setBusy(true);
        await closeLink(id, trainingKey);
        setBusy(false);
        router.refresh();
      }}>{t.trLinkClose}</button>
    </div>
  );
}
