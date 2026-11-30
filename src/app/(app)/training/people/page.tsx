import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldDict } from "@/lib/fieldLang";
import { fieldJobs } from "@/lib/fieldJobs";
import { currentSite } from "@/lib/site";
import { LOCALE_OF } from "@/lib/locale";
import { dayLabel, inLang, type TrainingListItem } from "@/lib/training";

/**
 * PEOPLE TRAINED (her ask, 30 Nov: "people who took and passed the training
 * should also be a searchable list"). By name or six-digit ID, one training or
 * all, passed only or everyone, this site or every site this person can see —
 * a Safety Director sees every job, a CSM the jobs they work.
 */
export default async function PeopleTrained({ searchParams }: {
  searchParams: Promise<{ q?: string; k?: string; all?: string; sites?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const allResults = sp.all === "1";
  const allSites = sp.sites === "1";
  const { user } = await session();
  const supabase = await createClient();
  const [{ t, lang }, jobs, { data: trs }] = await Promise.all([
    fieldDict(), fieldJobs(supabase, user!.id), supabase.rpc("training_list"),
  ]);
  const site = await currentSite(jobs);
  if (!site) redirect("/");
  const trainings = (trs ?? []) as TrainingListItem[];
  const jobName = new Map(jobs.map((j) => [j.id, j.name]));

  let query = supabase.from("poursafe_training_results")
    .select("id, training_key, training_title, person_name, employee_no, score, total, passed, taken_at, expires_on, project_id, source")
    .order("taken_at", { ascending: false }).limit(200);
  if (!allSites) query = query.eq("project_id", site.id);
  if (!allResults) query = query.eq("passed", true);
  if (sp.k) query = query.eq("training_key", sp.k);
  if (q) {
    if (/^\d+$/.test(q)) {
      // Training stays with the person (her rule, 30 Nov): a number they have
      // now in one company finds tests taken under an older one in another.
      const { data: people } = await supabase.rpc("training_people_by_number", { p_no: q });
      const ids = ((people ?? []) as string[]).filter((x) => /^[0-9a-f-]{36}$/.test(x));
      query = ids.length
        ? query.or(`employee_no.like.${q}%,hr_employee_id.in.(${ids.join(",")})`)
        : query.like("employee_no", `${q}%`);
    } else {
      query = query.ilike("person_name", `%${q.replace(/[%_,()]/g, " ")}%`);
    }
  }
  const { data: rows } = await query;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const loc = LOCALE_OF[lang];
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const v = { q: q || undefined, k: sp.k, all: sp.all, sites: sp.sites, ...over };
    Object.entries(v).forEach(([a, b]) => { if (b) p.set(a, b); });
    const s = p.toString();
    return `/training/people${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="fld-head">
        <Link href="/training" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{t.trPeople}</h1>
      </div>

      <form className="fld-trsearch" action="/training/people">
        <input name="q" defaultValue={q} placeholder={t.trSearch} enterKeyHint="search" autoComplete="off" />
        {sp.k && <input type="hidden" name="k" value={sp.k} />}
        {sp.all && <input type="hidden" name="all" value={sp.all} />}
        {sp.sites && <input type="hidden" name="sites" value={sp.sites} />}
      </form>
      <div className="fld-chips">
        <Link href={href({ sites: undefined })} className={`fld-chip${!allSites ? " on" : ""}`}>{t.trThisSite}</Link>
        <Link href={href({ sites: "1" })} className={`fld-chip${allSites ? " on" : ""}`}>{t.trAllSites}</Link>
        <Link href={href({ all: allResults ? undefined : "1" })} className={`fld-chip${!allResults ? " on" : ""}`}>{t.trPassedOnly}</Link>
      </div>
      {trainings.length > 1 && (
        <div className="fld-chips">
          <Link href={href({ k: undefined })} className={`fld-chip${!sp.k ? " on" : ""}`}>{t.trAllTrainings}</Link>
          {trainings.map((tr) => (
            <Link key={tr.key} href={href({ k: tr.key })} className={`fld-chip${sp.k === tr.key ? " on" : ""}`}>{inLang(tr.title, lang)}</Link>
          ))}
        </div>
      )}

      {(rows ?? []).length === 0 && <p className="fld-mut">{t.trNoResults}</p>}
      {(rows ?? []).map((r) => {
        const expired = !!r.expires_on && r.expires_on < today;
        const title = inLang(trainings.find((x) => x.key === r.training_key)?.title, lang) || r.training_title;
        return (
          <Link key={r.id} href={`/training/people/${r.id}`} className="fld-row">
            <span className={`fld-st ${expired ? "returned" : r.passed ? "reviewed" : "draft"}`}>
              {expired ? t.trExpired : r.passed ? t.trPassed : t.trFailed}
            </span>
            <b>{r.person_name}{r.employee_no ? ` · ${r.employee_no}` : ""}</b>
            <span className="fld-mut">
              {title} · {t.trScore(r.score, r.total)} · {dayLabel(r.taken_at, loc)}
              {r.passed && r.expires_on ? ` · ${t.trExpires(dayLabel(r.expires_on, loc))}` : ""}
              {allSites ? ` · ${r.project_id ? jobName.get(r.project_id) ?? "" : t.trNoSite}` : ""}
            </span>
          </Link>
        );
      })}
    </>
  );
}
