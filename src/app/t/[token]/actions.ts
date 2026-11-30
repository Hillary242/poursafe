"use server";

import { createClient } from "@/lib/supabase/server";
import type { Graded } from "@/lib/training";

/**
 * Hand in a crew-link test. No sign-in: the database checks the attempt came
 * from an open link and grades it there.
 */
export async function crewSubmit(input: { attempt: string; name: string; employeeNo: string; lang: string; answers: number[] }):
  Promise<{ ok: boolean; error?: string; result?: Graded }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("training_submit", {
    p_attempt: input.attempt, p_name: input.name.slice(0, 120), p_employee: null,
    p_employee_no: input.employeeNo || null, p_lang: input.lang, p_answers: input.answers,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, result: data as Graded };
}
