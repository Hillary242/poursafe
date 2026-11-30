import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldDict } from "@/lib/fieldLang";
import { fieldJobs } from "@/lib/fieldJobs";
import { currentSite } from "@/lib/site";
import { LOCALE_OF } from "@/lib/locale";
import { dayLabel, inLang, type TrainingListItem } from "@/lib/training";
import { LinkTools, MakeLink } from "./LinkTools";

/**
 * CREW LINK (her ask, 30 Nov: "build both ways"): a link and QR code for this
 * training on the site at the top. Workers open it on their own phones with no
 * sign-in, type their name (and ID if they know it) and take the test. A link
 * stays open 30 days unless it's closed here.
 */
export default async function TrainingLink({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { user } = await session();
  const supabase = await createClient();
  const [{ t, lang }, jobs, { data }] = await Promise.all([
    fieldDict(), fieldJobs(supabase, user!.id), supabase.rpc("training_list"),
  ]);
  const site = await currentSite(jobs);
  if (!site) redirect("/");
  const tr = ((data ?? []) as TrainingListItem[]).find((x) => x.key === key);
  if (!tr) notFound();

  const { data: links } = await supabase.from("poursafe_training_links")
    .select("id, token, expires_at, project_id").eq("training_key", key).or(`project_id.eq.${site.id},project_id.is.null`)
    .is("closed_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const open = await Promise.all((links ?? []).map(async (l) => {
    const url = `${origin}/t/${l.token}`;
    const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1F2124", light: "#ffffff" } });
    return { id: l.id, url, svg, until: dayLabel(l.expires_at, LOCALE_OF[lang]), siteName: l.project_id ? site.name : t.trNoSite };
  }));

  return (
    <>
      <div className="fld-head">
        <Link href="/training" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{t.trLinkTitle}</h1>
      </div>
      <p className="fld-trsub"><b>{inLang(tr.title, lang)}</b></p>
      <p className="fld-mut">{t.trLinkHelp}</p>

      <MakeLink trainingKey={key} siteName={site.name} hasSite={open.some((l) => l.siteName === site.name)}
        hasNoSite={open.some((l) => l.siteName !== site.name)} />
      {open.map((l) => (
        <div key={l.id} className="fld-card fld-trlink">
          {/* QRCode's own SVG markup, made on the server from our own URL. */}
          <div className="fld-trqr" dangerouslySetInnerHTML={{ __html: l.svg }} />
          <p className="fld-trlink-site"><b>{l.siteName}</b></p>
          <p className="fld-trlink-url">{l.url}</p>
          <p className="fld-mut">{t.trLinkUntil(l.until)}</p>
          <LinkTools id={l.id} url={l.url} trainingKey={key} title={inLang(tr.title, lang)} />
        </div>
      ))}
    </>
  );
}
