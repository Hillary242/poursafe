"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { session } from "@/lib/session";
import { fieldJobs } from "@/lib/fieldJobs";
import { currentSite } from "@/lib/site";
import type { Graded, Training } from "@/lib/training";

/**
 * Training on the CSM's phone (0277). The database opens the attempt (which
 * starts the video clock), grades the answers and keeps the result; these
 * only pass things along and say plainly when it refuses.
 */

async function site() {
  const { user } = await session();
  const supabase = await createClient();
  const s = await currentSite(await fieldJobs(supabase, user!.id));
  return { supabase, site: s };
}

/** Open the test for the person the phone is being handed to. */
export async function startTraining(key: string, forSite = true): Promise<{ ok: boolean; error?: string; attempt?: string; training?: Training }> {
  const { supabase, site: s } = await site();
  if (forSite && !s) return { ok: false, error: "Pick your site first." };
  // No site (her ask, 30 Nov): general training, not tied to a job.
  const { data, error } = await supabase.rpc("training_start", { p_key: key, p_project: forSite ? s!.id : null });
  if (error) return { ok: false, error: error.message };
  return { ok: true, attempt: data.attempt, training: data.training };
}

export async function submitTraining(input: {
  attempt: string; name: string; employeeId: string | null; employeeNo: string; lang: string; answers: number[];
}): Promise<{ ok: boolean; error?: string; result?: Graded }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("training_submit", {
    p_attempt: input.attempt, p_name: input.name, p_employee: input.employeeId,
    p_employee_no: input.employeeNo || null, p_lang: input.lang, p_answers: input.answers,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/training/people");
  return { ok: true, result: data as Graded };
}

/** A crew link for this training on the site at the top. */
export async function makeLink(key: string, forSite = true): Promise<{ ok: boolean; error?: string }> {
  const { supabase, site: s } = await site();
  if (forSite && !s) return { ok: false, error: "Pick your site first." };
  const { error } = await supabase.rpc("training_link_create", { p_key: key, p_project: forSite ? s!.id : null, p_days: 30 });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/training/${key}/link`);
  return { ok: true };
}

export async function closeLink(id: string, key: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("training_link_close", { p_link: id });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/training/${key}/link`);
  return { ok: true };
}

/** A supervisor puts a result on the right person (0280). The database checks who may. */
export async function setResultPerson(input: { resultId: string; employeeId: string | null; name: string }): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("training_result_set_person", {
    p_result: input.resultId, p_employee: input.employeeId, p_name: input.name,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/training/people");
  revalidatePath(`/training/people/${input.resultId}`);
  return { ok: true };
}
