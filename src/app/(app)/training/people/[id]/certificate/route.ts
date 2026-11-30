import { createClient } from "@/lib/supabase/server";
import { certificatePdf, pdfResponse } from "@/lib/certificatePdf";

/** A passed result's certificate, for someone allowed to see the result (RLS). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: r } = await supabase.from("poursafe_training_results")
    .select("id, person_name, employee_no, training_title, score, total, passed, taken_at, expires_on, project_id")
    .eq("id", id).maybeSingle();
  if (!r || !r.passed) return new Response("Not found", { status: 404 });
  const { data: jobs } = await supabase.rpc("field_job_names");
  const site = ((jobs ?? []) as { id: string; name: string }[]).find((j) => j.id === r.project_id)?.name ?? null;
  const bytes = await certificatePdf({
    id: r.id, person: r.person_name, employeeNo: r.employee_no, training: r.training_title,
    score: r.score, total: r.total, takenAt: r.taken_at, expiresOn: r.expires_on, site,
  });
  return pdfResponse(bytes, `${r.training_title} - ${r.person_name}`);
}
