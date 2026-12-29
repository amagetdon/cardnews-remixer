import { NextResponse } from "next/server";
import { joinTemplates, okVideo, splitTemplates } from "@/lib/me-data";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { currentUser, supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** 내 템플릿·즐겨찾기·지금 쓰는 템플릿 (사진·영상) — 로그인하면 어느 기기에서든 같게 */
export async function GET() {
  if (!AUTH_ENABLED) return NextResponse.json({ auth: false });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const { data, error } = await supabaseAdmin().from("user_data").select("templates, favorites, active_template").eq("user_id", user.id).maybeSingle();
  // 못 읽은 것을 '비어 있음'으로 알려 주면 기기 쪽 내용으로 덮어쓰게 된다
  if (error) {
    console.error("[me/data]", error);
    return NextResponse.json({ error: "불러오지 못했어요." }, { status: 500 });
  }
  const { templates, video } = splitTemplates(data?.templates);
  return NextResponse.json({ auth: true, uid: user.id, data: data ? { ...data, templates } : null, video });
}

/** 사진 쪽(templates·favorites)과 영상 쪽(video)을 따로 보낸다 — 안 보낸 쪽은 저장된 그대로 둔다 */
export async function PUT(req: Request) {
  if (!AUTH_ENABLED) return NextResponse.json({ ok: true });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { templates?: unknown; favorites?: unknown; active_template?: unknown; video?: unknown } | null;
  const photo = !!body && Array.isArray(body.templates) && Array.isArray(body.favorites);
  const video = okVideo(body?.video) ? body.video : null;
  if (!body || (!photo && !video)) return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  const db = supabaseAdmin();
  const { data: old, error: readErr } = await db.from("user_data").select("templates, favorites, active_template").eq("user_id", user.id).maybeSingle();
  if (readErr) {
    console.error("[me/data]", readErr);
    return NextResponse.json({ error: "저장하지 못했어요." }, { status: 500 });
  }
  const was = splitTemplates(old?.templates);
  const templates = joinTemplates(photo ? (body.templates as unknown[]) : was.templates, video ?? was.video);
  if (JSON.stringify(templates).length > 3_000_000) return NextResponse.json({ error: "템플릿이 너무 커요." }, { status: 413 });
  const { error } = await db.from("user_data").upsert({
    user_id: user.id,
    templates,
    favorites: photo ? body.favorites : (old?.favorites ?? []),
    active_template: photo ? (typeof body.active_template === "string" ? body.active_template : null) : (old?.active_template ?? null),
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[me/data]", error);
    return NextResponse.json({ error: "저장하지 못했어요." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
