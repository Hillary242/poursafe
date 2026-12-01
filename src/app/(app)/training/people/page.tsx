import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldDict } from "@/lib/fieldLang";
import { fieldJobs } from "@/lib/fieldJobs";
import { LOCALE_OF } from "@/lib/locale";
import { dayLabel, inLang, type TrainingListItem } from "@/lib/training";
import { PeopleFilters } from "./PeopleFilters";

const UUID = /^[0-9a-f-]{36}$/;

/**
 * PEOPLE TRAINED (her asks, 30 Nov / 1 Dec). It opens on EVERYONE — every
 * site, passed and not — under a header per training. Then: search by name or
 * employee number (any number they've had in any of our companies), and
 * filter by training, by site (several at once, "No site" included) and by
 * All / Passed / Not passed. A Safety Director sees every job; a CSM the jobs
 * they work (the database decides).
 */
export default async function PeopleTrained({ searchParams }: {
  searchParams: Promise<{ q?: string; k?: string; s?: string; r?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const keys = (sp.k ?? "").split(",").filter((x) => /^[a-z0-9_-]+$/.test(x));
  const siteIds = (sp.s ?? "").split(",").filter((x) => UUID.test(x));
  const noSite = (sp.s ?? "").split(",").includes("none");
  const res = sp.r === "passed" || sp.r === "failed" ? sp.r : "";

  const { user } = await session();
  const supabase = await createClient();
  const [{ t, lang }, jobs, { data: trs }] = await Promise.all([
    fieldDict(), fieldJobs(supabase, user!.id), supabase.rpc("training_list"),
  ]);
  const trainings = (trs ?? []) as TrainingListItem[];
  const jobName = new Map(jobs.map((j) => [j.id, j.name]));

  let query = supabase.from("poursafe_training_results")
    .select("id, training_key, training_title, person_name, employee_no, score, total, passed, taken_at, expires_on, project_id")
    .order("taken_at", { ascending: false }).limit(500);
  if (keys.length) query = query.in("training_key", keys);
  if (res) query = query.eq("passed", res === "passed");
  if (siteIds.length || noSite) {
    const parts = [...(siteIds.length ? [`project_id.in.(${siteIds.join(",")})`] : []), ...(noSite ? ["project_id.is.null"] : [])];
    query = query.or(parts.join(","));
  }
  if (q) {
    if (/^\d+$/.test(q)) {
      // Training stays with the person (her rule, 30 Nov): a number they have
      // now in one company finds tests taken under an older one in another.
      const { data: people } = await supabase.rpc("training_people_by_number", { p_no: q });
      const ids = ((people ?? []) as string[]).filter((x) => UUID.test(x));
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

  // A header per training, in PourSafe's order; anything older at the end.
  const order = new Map(trainings.map((tr, i) => [tr.key, i]));
  const groups = new Map<string, NonNullable<typeof rows>>();
  for (const r of rows ?? []) groups.set(r.training_key, [...(groups.get(r.training_key) ?? []), r]);
  const sorted = [...groups.entries()].sort((a, b) => (order.get(a[0]) ?? 999) - (order.get(b[0]) ?? 999));

  return (
    <>
      <div className="fld-head">
        <Link href="/training" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{t.trPeople}</h1>
      </div>

      <form className="fld-trsearch" action="/training/people">
        <input name="q" defaultValue={q} placeholder={t.trSearch} enterKeyHint="search" autoComplete="off" />
        {sp.k && <input type="hidden" name="k" value={sp.k} />}
        {sp.s && <input type="hidden" name="s" value={sp.s} />}
        {res && <input type="hidden" name="r" value={res} />}
      </form>
      <PeopleFilters
        trainings={trainings.map((tr) => ({ id: tr.key, label: inLang(tr.title, lang) }))}
        sites={[...jobs.map((j) => ({ id: j.id, label: j.name })), { id: "none", label: t.trNoSite }]} />

      {sorted.length === 0 && <p className="fld-mut">{t.trNoResults}</p>}
      {sorted.map(([key, list]) => {
        const title = inLang(trainings.find((x) => x.key === key)?.title, lang) || list[0].training_title;
        return (
          <section key={key} className="fld-pgroup">
            <h2 className="fld-pgroup-h"><span>{title}</span><i>{list.length}</i></h2>
            {list.map((r) => {
              const expired = !!r.expires_on && r.expires_on < today;
              return (
                <Link key={r.id} href={`/training/people/${r.id}`} className="fld-row">
                  <span className={`fld-st ${expired ? "returned" : r.passed ? "reviewed" : "draft"}`}>
                    {expired ? t.trExpired : r.passed ? t.trPassed : t.trFailed}
                  </span>
                  <b>{r.person_name}{r.employee_no ? ` · ${r.employee_no}` : ""}</b>
                  <span className="fld-mut">
                    {t.trScore(r.score, r.total)} · {dayLabel(r.taken_at, loc)}
                    {r.passed && r.expires_on ? ` · ${t.trExpires(dayLabel(r.expires_on, loc))}` : ""}
                    {` · ${r.project_id ? jobName.get(r.project_id) ?? "" : t.trNoSite}`}
                  </span>
                </Link>
              );
            })}
          </section>
        );
      })}
    </>
  );
}
