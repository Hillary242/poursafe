import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldDict } from "@/lib/fieldLang";
import { fieldJobs } from "@/lib/fieldJobs";
import { currentSite } from "@/lib/site";
import { inLang, type TrainingListItem } from "@/lib/training";
import { GiveTest } from "./GiveTest";

/** Give a training on this phone: pick the worker, hand the phone over. */
export default async function GiveTraining({ params }: { params: Promise<{ key: string }> }) {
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

  return (
    <>
      <div className="fld-head">
        <Link href="/training" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{inLang(tr.title, lang)}</h1>
      </div>
      <GiveTest trainingKey={key} siteId={site.id} siteName={site.name} lang={lang} />
    </>
  );
}
