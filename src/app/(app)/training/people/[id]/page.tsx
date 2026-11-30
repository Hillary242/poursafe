import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldDict } from "@/lib/fieldLang";
import { fieldJobs } from "@/lib/fieldJobs";
import { LOCALE_OF } from "@/lib/locale";
import { CertificateButton } from "@/app/CertificateButton";
import { ChangePerson } from "./ChangePerson";
import { dayLabel, inLang, questionsIn, type Training } from "@/lib/training";

/** One test result: the score, the certificate, and every answer against the right one. */
export default async function TrainingResult({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await session();
  const supabase = await createClient();
  const [{ t, lang }, { data: r }, jobs] = await Promise.all([
    fieldDict(),
    supabase.from("poursafe_training_results").select("*").eq("id", id).maybeSingle(),
    fieldJobs(supabase, user!.id),
  ]);
  if (!r) notFound();
  const [{ data: tr }, { data: history }] = await Promise.all([
    supabase.rpc("training_get", { p_key: r.training_key }),
    // Everything this HR person has taken, in any of our companies (her rule, 30 Nov).
    r.hr_employee_id
      ? supabase.from("poursafe_training_results")
          .select("id, training_title, training_key, score, total, passed, taken_at, expires_on")
          .eq("hr_employee_id", r.hr_employee_id).neq("id", r.id).order("taken_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  const training = tr as Training | null;
  // The questions are shown back only when they are still the ones this person answered.
  const qs = training && training.version === r.version ? questionsIn(training, r.lang) : null;
  const loc = LOCALE_OF[lang];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const expired = !!r.expires_on && r.expires_on < today;

  return (
    <>
      <div className="fld-head">
        <Link href="/training/people" className="fld-back" aria-label={t.back}>‹</Link>
        <h1 className="fld-h1">{t.trResult}</h1>
      </div>
      <div className={`fld-card fld-trresult ${r.passed && !expired ? "pass" : "fail"}`}>
        <b className="fld-trresult-name">{r.person_name}{r.employee_no ? ` · ${r.employee_no}` : ""}</b>
        {r.person_was && <span className="fld-mut">{t.idChanged(r.person_was)}</span>}
        <span>{training ? inLang(training.title, lang) : r.training_title}</span>
        <b className="fld-trresult-big">{expired ? t.trExpired : r.passed ? t.trPassed : t.trFailed}</b>
        <span>{t.trScore(r.score, r.total)} · {dayLabel(r.taken_at, loc)}</span>
        {r.passed && <span className="fld-mut">{r.expires_on ? t.trExpires(dayLabel(r.expires_on, loc)) : t.trNoExpiry}</span>}
        <span className="fld-mut">{r.project_id ? jobs.find((j) => j.id === r.project_id)?.name ?? "" : t.trNoSite} · {t.trVia(r.source)}</span>
        <ChangePerson resultId={r.id} projectId={r.project_id} />
        {r.passed && <CertificateButton href={`/training/people/${r.id}/certificate`} label={t.trCertificate} />}
      </div>

      {r.hr_employee_id && (
        <>
          <h2 className="fld-h2">{t.trHistory}</h2>
          <p className="fld-mut fld-trhist-note">{t.trHistoryNote}</p>
          {(history ?? []).map((h: any) => {
            const exp = !!h.expires_on && h.expires_on < today;
            return (
              <Link key={h.id} href={`/training/people/${h.id}`} className="fld-row">
                <span className={`fld-st ${exp ? "returned" : h.passed ? "reviewed" : "draft"}`}>{exp ? t.trExpired : h.passed ? t.trPassed : t.trFailed}</span>
                <b>{h.training_title}</b>
                <span className="fld-mut">{t.trScore(h.score, h.total)} · {dayLabel(h.taken_at, loc)}{h.passed && h.expires_on ? ` · ${t.trExpires(dayLabel(h.expires_on, loc))}` : ""}</span>
              </Link>
            );
          })}
        </>
      )}

      {qs && (
        <ol className="fld-trqs">
          {qs.map((q, i) => {
            const mine = r.answers[i], right = r.correct[i];
            return (
              <li key={i} className={`fld-trq ${mine === right ? "right" : "wrong"}`}>
                <p className="fld-trq-q"><span>{i + 1}</span>{q.q}</p>
                {q.o.map((o, j) => (
                  <div key={j} className={`fld-trans${j === right ? " is-right" : ""}${j === mine && mine !== right ? " is-wrong" : ""}`}>
                    <span>{o}</span>
                    {j === mine && <small>{t.trYourAnswer}</small>}
                    {j === right && j !== mine && <small>{t.trRightAnswer}</small>}
                  </div>
                ))}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
