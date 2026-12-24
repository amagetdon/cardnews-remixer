import { devFile } from "@/lib/bio/store";

export const runtime = "nodejs";

/** 로컬 개발에서 올린 사진 보여 주기 (실서비스는 Supabase 저장소 주소를 바로 쓴다) */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const buf = await devFile(name);
  if (!buf) return new Response("not found", { status: 404 });
  const ext = name.split(".").pop();
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "image/jpeg";
  return new Response(new Uint8Array(buf), { headers: { "content-type": type, "cache-control": "public, max-age=3600" } });
}
