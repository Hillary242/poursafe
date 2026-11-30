"use client";

import { useState } from "react";
import { FIELD_DICT, type FieldLang } from "@/lib/fieldI18n";
import { LOCALE } from "@/app/I18n";
import { dayLabel, inLang, questionsIn, type Graded, type Training } from "@/lib/training";
import { GatedVideo } from "@/app/GatedVideo";
import { PdfPages } from "@/app/PdfPages";
import { CertificateButton } from "@/app/CertificateButton";

export type SubmitInput = { name: string; employeeNo: string; lang: FieldLang; answers: number[] };
export type SubmitResult = { ok: boolean; error?: string; result?: Graded };

/**
 * ONE TEST, taken by the worker holding the phone (her ask, 30 Nov) — on the
 * CSM's phone after a hand-over, or on their own through a crew link. The test
 * has its own language switch: the worker may read Spanish while the CSM's app
 * is in English.
 *
 * Videos first. The questions stay hidden until every video has been watched
 * to the end (GatedVideo). Then one answer per question, handed in to the
 * database, which grades it and sends back the right answers to show.
 */
export function TrainingTest({ training, startLang, who, askName, submit, certHref, onNext, nextLabel }: {
  training: Training; startLang: FieldLang;
  /** The person, when the CSM already picked them (hand-over). */
  who?: string;
  /** Crew link: the worker types their own name and ID. */
  askName?: boolean;
  submit: (input: SubmitInput) => Promise<SubmitResult>;
  certHref: (resultId: string) => string;
  onNext?: () => void; nextLabel?: string;
}) {
  const [lang, setLang] = useState<FieldLang>(startLang);
  const t = FIELD_DICT[lang];
  const qs = questionsIn(training, lang);
  const [name, setName] = useState("");
  const [empNo, setEmpNo] = useState("");
  const [watched, setWatched] = useState<boolean[]>(() => training.videos.map(() => false));
  const [answers, setAnswers] = useState<(number | null)[]>(() => qs.map(() => null));
  const [spec, setSpec] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<Graded | null>(null);

  const allWatched = watched.every(Boolean);
  const answered = answers.filter((a) => a !== null).length;

  const go = async () => {
    if (askName && !name.trim()) { setErr(t.trPickFirst); return; }
    if (answered < qs.length) { setErr(t.trAnswerAll); return; }
    setBusy(true); setErr(null);
    const r = await submit({ name: (who ?? name).trim(), employeeNo: empNo, lang, answers: answers as number[] });
    setBusy(false);
    if (!r.ok || !r.result) { setErr(r.error ?? "That didn't go through."); return; }
    setResult(r.result);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const header = (
    <div className="fld-trhead">
      <h1 className="fld-h1">{inLang(training.title, lang)}</h1>
      {inLang(training.subtitle, lang) && <p className="fld-mut">{inLang(training.subtitle, lang)}</p>}
      {(who || (result && name)) && <p className="fld-trwho"><b>{who ?? name}</b></p>}
    </div>
  );

  if (result) {
    return (
      <>
        {header}
        <div className={`fld-card fld-trresult ${result.passed ? "pass" : "fail"}`}>
          <b className="fld-trresult-big">{result.passed ? t.trPassed : t.trFailed}</b>
          <span>{t.trScore(result.score, result.total)}</span>
          {result.passed
            ? <span className="fld-mut">{result.expires_on ? t.trExpires(dayLabel(result.expires_on, LOCALE[lang])) : t.trNoExpiry}</span>
            : <span className="fld-mut">{t.trNeedToPass(result.pass_mark)}</span>}
          {result.passed && <CertificateButton href={certHref(result.id)} label={t.trCertificate} />}
          {onNext && <button type="button" className="fld-big ghost" onClick={onNext}>{nextLabel ?? t.trNext}</button>}
        </div>
        <ol className="fld-trqs">
          {qs.map((q, i) => {
            const mine = answers[i]!, right = result.correct[i];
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
      </>
    );
  }

  return (
    <>
      {header}
      <div className="fld-f"><span>{t.trLanguage}</span>
        <div className="fld-seg three">
          {(["en", "es", "pt"] as FieldLang[]).map((l) => (
            <button key={l} type="button" className={lang === l ? "on" : ""} onClick={() => setLang(l)}>
              {l === "en" ? "English" : l === "es" ? "Español" : "Português"}
            </button>
          ))}
        </div>
      </div>

      {askName && (
        <div className="fld-card fld-trname">
          <label className="fld-f"><span>{t.trTraineeName}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
          <label className="fld-f"><span>{t.trTraineeId}</span>
            <input value={empNo} onChange={(e) => setEmpNo(e.target.value.replace(/[^\d]/g, "").slice(0, 6))} inputMode="numeric" /></label>
        </div>
      )}

      {training.spec_url && (
        <>
          <button type="button" className="fld-big ghost" onClick={() => setSpec((s) => !s)} aria-expanded={spec}>{t.trSpec}</button>
          {spec && <PdfPages url={training.spec_url} sharp loadingText={t.drawLoading} failText={t.drawFailed} />}
        </>
      )}

      {training.videos.length > 0 && (
        <section className="fld-trvideos">
          <h2 className="fld-h2">{t.trWatch}</h2>
          {!allWatched && <p className="fld-info">{t.trWatchAll}</p>}
          {training.videos.map((v, i) => (
            <div key={i}>
              {training.videos.length > 1 && <p className="fld-mut fld-trvideo-n">{t.trWatchN(i + 1, training.videos.length)}{inLang(v.title, lang) ? ` · ${inLang(v.title, lang)}` : ""}</p>}
              <GatedVideo video={v} done={watched[i]} onDone={() => setWatched((w) => w.map((x, j) => (j === i ? true : x)))} />
            </div>
          ))}
        </section>
      )}

      {allWatched && (
        <>
          <p className="fld-mut fld-tronep">{t.trOnePerQ(training.pass_mark, qs.length)}</p>
          <ol className="fld-trqs">
            {qs.map((q, i) => (
              <li key={i} className="fld-trq">
                <p className="fld-trq-q"><span>{i + 1}</span>{q.q}</p>
                {q.o.map((o, j) => (
                  <label key={j} className={`fld-trans pick${answers[i] === j ? " on" : ""}`}>
                    <input type="radio" name={`q${i}`} checked={answers[i] === j}
                      onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))} />
                    <span>{o}</span>
                  </label>
                ))}
              </li>
            ))}
          </ol>
          <div className="fld-trfoot">
            <p className="fld-mut">{t.trAnswered(answered, qs.length)}</p>
            {err && <div className="fld-alert">{err}</div>}
            <button type="button" className="fld-big" disabled={busy} onClick={go}>{busy ? t.trSubmitting : t.trSubmit}</button>
          </div>
        </>
      )}
    </>
  );
}
