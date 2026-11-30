"use client";

import { TrainingTest } from "@/app/TrainingTest";
import type { FieldLang } from "@/lib/fieldI18n";
import type { Training } from "@/lib/training";
import { crewSubmit } from "./actions";

/** The test on a worker's own phone: they type their own name (and ID if they know it). */
export function CrewTest({ token, attempt, training, lang }: { token: string; attempt: string; training: Training; lang: FieldLang }) {
  return (
    <TrainingTest training={training} startLang={lang} askName
      submit={(x) => crewSubmit({ attempt, name: x.name, employeeNo: x.employeeNo, lang: x.lang, answers: x.answers })}
      certHref={(id) => `/t/${token}/certificate/${id}`}
      onNext={() => window.location.reload()} />
  );
}
