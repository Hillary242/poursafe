import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldDict } from "@/lib/fieldLang";
import { fieldJobs } from "@/lib/fieldJobs";
import { currentSite } from "@/lib/site";
import { inLang, type TrainingListItem } from "@/lib/training";

/**
 * TRAINING (0277, her ask 30 Nov): the trainings, each given on this phone
 * (pick the worker, hand the phone over) or through a crew link the workers
 * open on their own phones — and the searchable list of who has taken what.
 */
export default async function TrainingHome() {
  const { user } = await session();
  const supabase = await createClient();
  const [{ t, lang }, jobs, { data }] = await Promise.all([
    fieldDict(), fieldJobs(supabase, user!.id), supabase.rpc("training_list"),
  ]);
  const site = await currentSite(jobs);
  if (!site) redirect("/");
  const list = (data ?? []) as TrainingListItem[];

  return (
    <>
      <div className="fld-head">
        <Link href="/" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{t.secTraining}</h1>
      </div>

      <Link href="/training/people" className="fld-tile">
        <span className="fld-tile-ic" aria-hidden>🔎</span>
        <b>{t.trPeople}</b>
        <small>{t.trPeopleSub}</small>
      </Link>

      {list.length === 0 && <p className="fld-mut">{t.trNone}</p>}
      {list.map((tr) => (
        <div key={tr.key} className="fld-card fld-trcard">
          <h2>{inLang(tr.title, lang)}</h2>
          {inLang(tr.subtitle, lang) && <p className="fld-mut">{inLang(tr.subtitle, lang)}</p>}
          <p className="fld-trmeta">
            {tr.videos > 0 && <span>{t.trVideos(tr.videos)}</span>}
            <span>{t.trQuestions(tr.total, tr.pass_mark)}</span>
            <span>{t.trLasts(tr.valid_months)}</span>
          </p>
          <Link href={`/training/${tr.key}`} className="fld-big">{t.trGiveHere}</Link>
          <Link href={`/training/${tr.key}/link`} className="fld-big ghost">{t.trCrewLink}</Link>
        </div>
      ))}
    </>
  );
}
