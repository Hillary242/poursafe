"use server";

import { createClient } from "@/lib/supabase/server";
import type { Graded } from "@/lib/training";

/**
 * A crew link (0277/0280). No sign-in: the database checks the attempt came
 * from an open link, limits the lookups, and grades it there.
 */
export async function crewLookup(input: { attempt: string; last4: string }):
  Promise<{ ok: boolean; error?: string; hits?: { id: string; name: string }[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("training_public_lookup", { p_attempt: input.attempt, p_last4: input.last4 });
  if (error) return { ok: false, error: error.message };
  return { ok: true, hits: (data ?? []) as { id: string; name: string }[] };
}

export async function crewSubmit(input: { attempt: string; name: string; employeeId: string | null; lang: string; answers: number[] }):
  Promise<{ ok: boolean; error?: string; result?: Graded }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("training_submit", {
    p_attempt: input.attempt, p_name: input.name.slice(0, 120), p_employee: input.employeeId,
    p_employee_no: null, p_lang: input.lang, p_answers: input.answers,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, result: data as Graded };
}
