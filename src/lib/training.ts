import type { FieldLang } from "@/lib/fieldI18n";

/**
 * PourSafe TRAINING (0277, her ask 30 Nov). A training lives in the database:
 * its title and questions in all three languages, any videos, a spec sheet, a
 * pass mark and how long a pass lasts. The answer key never leaves the
 * database — the phone gets the questions, hands the answers in, and the
 * database grades them.
 */
export type L3 = Partial<Record<FieldLang, string>>;
export type TrainingVideo = { title?: L3; kind: "youtube" | "file"; url: string; seconds: number };
export type TrainingQuestion = { q: string; o: string[] };
export type Training = {
  key: string; version: number; title: L3; subtitle: L3; spec_url: string | null;
  videos: TrainingVideo[]; questions: Partial<Record<FieldLang, TrainingQuestion[]>>;
  pass_mark: number; valid_months: number | null; total: number;
};
export type TrainingListItem = {
  key: string; title: L3; subtitle: L3; videos: number; total: number; pass_mark: number; valid_months: number | null;
};
export type Graded = {
  id: string; score: number; total: number; passed: boolean; pass_mark: number; correct: number[]; expires_on: string | null;
  /** Who it was recorded for (0280) — the full HR name when they were looked up. */
  person?: string;
};

/** The text in this language, or English when a training hasn't got it. */
export const inLang = (o: L3 | undefined, lang: FieldLang) => o?.[lang] || o?.en || "";
export const questionsIn = (t: Training, lang: FieldLang) =>
  (t.questions[lang]?.length ? t.questions[lang] : t.questions.en) ?? [];

/** A YouTube link's video id (watch, youtu.be, shorts, embed), or null. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("youtu.be")) return u.pathname.slice(1).split("/")[0] || null;
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    const m = u.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{6,})/);
    return m ? m[1] : null;
  } catch { return null; }
}

/** A date (yyyy-mm-dd) for people, in the phone's language. */
export const dayLabel = (d: string, locale: string) =>
  new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
