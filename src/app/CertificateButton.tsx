"use client";

import { useEffect, useState } from "react";
import { useT } from "@/app/I18n";
import { PdfPages } from "@/app/PdfPages";

/**
 * A certificate, opened INSIDE PourSafe with an ✕ to close it (her note, 30 Nov:
 * from the home-screen app a PDF opened in its own tab had no way back). The
 * pages are drawn here, the way drawings and signed forms are, with a download
 * link for anyone who wants the file itself.
 */
export function CertificateButton({ href, label }: { href: string; label: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <button type="button" className="fld-big" onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <div className="fld-certview" role="dialog" aria-modal="true" aria-label={label}>
          <div className="fld-certview-bar">
            <b>{label}</b>
            <a href={href} download className="fld-certview-dl">{t.drawDownload}</a>
            <button type="button" className="fld-certview-x" aria-label={t.close} onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="fld-certview-body">
            <PdfPages url={href} sharp loadingText={t.drawLoading} failText={t.drawFailed} />
          </div>
        </div>
      )}
    </>
  );
}
