import type { Metadata, Viewport } from "next";
import { createClient } from "@/lib/supabase/server";
import { FIELD_BRAND } from "@/lib/fieldBrand";
import { fieldDict } from "@/lib/fieldLang";
import { FieldI18n } from "../../I18n";
import { BrandFonts, Wordmark } from "../../Logo";
import type { Training } from "@/lib/training";
import { CrewTest } from "./CrewTest";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${FIELD_BRAND.name} · Training`, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: FIELD_BRAND.charcoal };

/**
 * A CREW LINK (0277): one training on one job, opened on a worker's own phone
 * with NO sign-in. The link is the key — it stops working when it is closed in
 * PourSafe or after its 30 days. Each opening starts a fresh attempt, which
 * starts the video clock.
 */
export default async function CrewLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { lang, t } = await fieldDict();
  const supabase = await createClient();
  const { data } = /^[0-9a-f]{32}$/.test(token)
    ? await supabase.rpc("training_public_start", { p_token: token })
    : { data: null };
  const open = data as { attempt: string; site: string | null; training: Training } | null;

  return (
    <FieldI18n lang={lang}>
      <BrandFonts />
      <div className="fld">
        <header className="fld-top">
          <span className="fld-brand"><Wordmark width={128} reversed /></span>
          {open?.site && <span className="fld-trsite">{open.site}</span>}
        </header>
        <main className="fld-main">
          {open
            ? <CrewTest token={token} attempt={open.attempt} training={open.training} lang={lang} />
            : <div className="fld-card"><p>{t.trLinkClosed}</p></div>}
        </main>
      </div>
    </FieldI18n>
  );
}
