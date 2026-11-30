import { createClient } from "@/lib/supabase/server";
import { certificatePdf, pdfResponse } from "@/lib/certificatePdf";

/** The certificate of a test taken through this crew link (the link and the result must match). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  if (!/^[0-9a-f]{32}$/.test(token) || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("training_public_result", { p_token: token, p_result: id });
  const r = data as { id: string; person_name: string; employee_no: string | null; training_title: string; score: number;
    total: number; passed: boolean; taken_at: string; expires_on: string | null; site: string | null } | null;
  if (!r || !r.passed) return new Response("Not found", { status: 404 });
  const bytes = await certificatePdf({
    id: r.id, person: r.person_name, employeeNo: r.employee_no, training: r.training_title,
    score: r.score, total: r.total, takenAt: r.taken_at, expiresOn: r.expires_on, site: r.site,
  });
  return pdfResponse(bytes, `${r.training_title} - ${r.person_name}`);
}
