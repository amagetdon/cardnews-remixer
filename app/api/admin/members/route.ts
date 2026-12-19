import { NextResponse } from "next/server";
import { adminOnly } from "@/lib/admin-guard";
import { isAdmin } from "@/lib/members";
import { supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** 가입한 사람 전부 — 회원 상태·키 등록 여부·가입일·마지막 접속 */
export async function GET() {
  const me = await adminOnly();
  if (me instanceof NextResponse) return me;
  const db = supabaseAdmin();
  const users: { id: string; email?: string; created_at: string; last_sign_in_at?: string | null; app_metadata?: { provider?: string } }[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return NextResponse.json({ error: "회원 목록을 못 불러왔어요." }, { status: 500 });
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const [mres, { data: keys }] = await Promise.all([
    db.from("members").select("user_id, status, joined_at, plan, expires_at"),
    db.from("user_secrets").select("user_id"),
  ]);
  // access.sql 을 아직 안 돌렸으면 예전 칸만
  const members = (mres.error ? (await db.from("members").select("user_id, status, joined_at")).data : mres.data) as
    | { user_id: string; status: string; joined_at: string; plan?: string | null; expires_at?: string | null }[]
    | null;
  const m = new Map((members ?? []).map((x) => [x.user_id, x]));
  const k = new Set((keys ?? []).map((x) => x.user_id));
  const list = users
    .map((u) => {
      const admin = isAdmin(u as never);
      return {
        id: u.id,
        email: u.email ?? "",
        provider: u.app_metadata?.provider ?? "email",
        createdAt: u.created_at,
        lastSignIn: u.last_sign_in_at ?? null,
        status: admin
          ? "admin"
          : m.get(u.id)?.status === "active" && m.get(u.id)?.expires_at && new Date(m.get(u.id)!.expires_at!).getTime() < Date.now()
            ? "expired"
            : (m.get(u.id)?.status ?? "none"),
        plan: admin ? null : (m.get(u.id)?.plan ?? null),
        expiresAt: admin ? null : (m.get(u.id)?.expires_at ?? null),
        joinedAt: m.get(u.id)?.joined_at ?? null,
        hasKey: k.has(u.id),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ members: list });
}

/** 내보내기(block) · 다시 허용(allow) · 수강생(무제한)으로 바꾸기(student) · 계정 삭제(delete) */
export async function PATCH(req: Request) {
  const me = await adminOnly();
  if (me instanceof NextResponse) return me;
  const body = (await req.json().catch(() => null)) as { userId?: string; action?: string } | null;
  const id = body?.userId;
  if (!id || !["block", "allow", "student", "delete"].includes(body?.action ?? "")) {
    return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }
  if (id === me.id) return NextResponse.json({ error: "내 계정은 여기서 바꿀 수 없어요." }, { status: 400 });
  const db = supabaseAdmin();
  if (body!.action === "delete") {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) return NextResponse.json({ error: "삭제하지 못했어요." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  const { data: u } = await db.auth.admin.getUserById(id);
  if (body!.action === "student") {
    const { error } = await db
      .from("members")
      .upsert({ user_id: id, email: u.user?.email ?? null, status: "active", plan: "student", expires_at: null });
    if (error) return NextResponse.json({ error: "바꾸지 못했어요. Supabase 에 access.sql 을 먼저 실행해 주세요." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  const { error } = await db
    .from("members")
    .upsert({ user_id: id, email: u.user?.email ?? null, status: body!.action === "block" ? "blocked" : "active" });
  if (error) return NextResponse.json({ error: "바꾸지 못했어요." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
