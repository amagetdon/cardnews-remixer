import { NextResponse } from "next/server";
import { accessSettings, memberInfo, normalizeCode } from "@/lib/members";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { currentUser, supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * 시크릿 코드 넣고 회원 되기
 * - 일반 코드: 관리자가 정한 마감일까지 이용 (1년 사용권)
 * - 수강생 코드: 무제한. 일반 코드로 이미 들어온 사람도 넣으면 무제한으로 바뀐다
 */
export async function POST(req: Request) {
  if (!AUTH_ENABLED) return NextResponse.json({ ok: true });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const me = await memberInfo(user);
  if (me.status === "blocked") return NextResponse.json({ error: "이용이 중지된 계정이에요. 운영자에게 문의해 주세요." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { code?: string } | null;
  const code = normalizeCode(body?.code ?? "");
  const set = await accessSettings();
  const isStudent = !!code && !!set.studentCode && code === normalizeCode(set.studentCode);
  const isInvite = !!code && !!set.inviteCode && code === normalizeCode(set.inviteCode);

  // 이미 이용 중이면: 수강생 코드로 바꾸는 경우만 진행
  if (me.status === "active" && !(isStudent && me.plan !== "student" && me.plan !== "admin")) {
    if (isStudent || isInvite || !code) return NextResponse.json({ ok: true, plan: me.plan, expiresAt: me.expiresAt });
  }
  if (!isStudent && !isInvite) {
    // 마구 넣어 보기를 늦춘다
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "시크릿 코드가 맞지 않아요. 받은 코드를 다시 확인해 주세요." }, { status: 400 });
  }
  if (isInvite && !isStudent && set.inviteExpiresAt && new Date(set.inviteExpiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: "이 코드는 사용 기간이 끝났어요. 운영자에게 새 코드를 받아 주세요." }, { status: 400 });
  }

  const row = isStudent
    ? { user_id: user.id, email: user.email, status: "active", plan: "student", expires_at: null }
    : { user_id: user.id, email: user.email, status: "active", plan: "year", expires_at: set.inviteExpiresAt };
  let { error } = await supabaseAdmin().from("members").upsert(row);
  if (error && /plan|expires_at/.test(error.message)) {
    // access.sql 을 아직 안 돌렸으면 예전처럼
    ({ error } = await supabaseAdmin().from("members").upsert({ user_id: user.id, email: user.email, status: "active" }));
  }
  if (error) {
    console.error("[me/join]", error);
    return NextResponse.json({ error: "잠시 문제가 생겼어요. 다시 눌러 주세요." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, plan: row.plan, expiresAt: row.expires_at });
}
