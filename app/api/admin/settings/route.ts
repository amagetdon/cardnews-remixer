import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { adminOnly } from "@/lib/admin-guard";
import { accessSettings, normalizeCode } from "@/lib/members";
import { supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  const me = await adminOnly();
  if (me instanceof NextResponse) return me;
  return NextResponse.json(await accessSettings());
}

/**
 * 코드 바꾸기
 * - { target: "invite" | "student", code } 로 직접 정하거나 { target, regenerate: true } 로 새로 만들기
 * - { inviteExpiresAt: "2027-12-21" } 로 일반 코드 이용 마감일 바꾸기 (그날 밤 11:59까지, 한국 시간)
 */
export async function PUT(req: Request) {
  const me = await adminOnly();
  if (me instanceof NextResponse) return me;
  const body = (await req.json().catch(() => null)) as
    | { target?: "invite" | "student"; code?: string; regenerate?: boolean; inviteExpiresAt?: string | null }
    | null;
  const db = supabaseAdmin();
  const now = new Date().toISOString();

  if (body && "inviteExpiresAt" in body) {
    const v = body.inviteExpiresAt;
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return NextResponse.json({ error: "날짜 모양이 아니에요." }, { status: 400 });
    const { error } = await db.from("app_settings").update({ invite_expires_at: v ? `${v}T23:59:59+09:00` : null, updated_at: now }).eq("id", 1);
    if (error) return NextResponse.json({ error: "저장하지 못했어요. Supabase 에 access.sql 을 먼저 실행해 주세요." }, { status: 500 });
    return NextResponse.json(await accessSettings());
  }

  const target = body?.target === "student" ? "student" : "invite";
  const prefix = target === "student" ? "DONVIP" : "DON";
  const code = body?.regenerate ? `${prefix}-${randomBytes(4).toString("hex").toUpperCase().slice(0, 6)}` : normalizeCode(body?.code ?? "");
  if (code.length < 4 || code.length > 40) {
    return NextResponse.json({ error: "코드는 4~40자로 정해 주세요." }, { status: 400 });
  }
  const cur = await accessSettings();
  const other = target === "student" ? cur.inviteCode : cur.studentCode;
  if (other && normalizeCode(other) === code) return NextResponse.json({ error: "일반 코드와 수강생 코드는 서로 달라야 해요." }, { status: 400 });
  const { error } = await db
    .from("app_settings")
    .update(target === "student" ? { student_code: code, updated_at: now } : { invite_code: code, updated_at: now })
    .eq("id", 1);
  if (error) return NextResponse.json({ error: "저장하지 못했어요." }, { status: 500 });
  return NextResponse.json(await accessSettings());
}
