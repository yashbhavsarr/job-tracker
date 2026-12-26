import { NextResponse, type NextRequest } from "next/server";
import { bucket, ownedPath, resumeId } from "@/features/resumes/model";
import { getAccountContext } from "@/server/auth";
import { hasRecovery } from "@/server/recovery";
import { authHeaders } from "@/server/auth-request";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  const context = await getAccountContext();
  if (!context || await hasRecovery(context.user)) return new Response("Sign in again.", { status: 401, headers: authHeaders });
  const { user, client } = context;
  const unavailable = () => new Response("Résumé unavailable.", { status: 404, headers: authHeaders });
  if (!resumeId.safeParse(id).success) return unavailable();
  const { data } = await client.from("resumes").select("storage_path")
    .match({ id, user_id: user.id, deleting: false }).maybeSingle();
  if (!data || !ownedPath(data.storage_path, user.id)) return unavailable();
  const signed = await client.storage.from(bucket).createSignedUrl(data.storage_path, 60, {
    download: request.nextUrl.searchParams.get("download") === "1" ? "resume.pdf" : false,
  });
  if (signed.error) return unavailable();
  return NextResponse.redirect(signed.data.signedUrl, { headers: authHeaders });
}
