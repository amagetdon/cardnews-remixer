import { NextResponse } from "next/server";
import { requireMember } from "@/lib/members";
import { UserFacingError } from "@/lib/errors";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { currentUser } from "@/lib/supabase/server";
import { DEV_USER_ID, isDevStore } from "./store";

/** '내 페이지' 고치기는 로그인한 회원 본인만 (로컬 개발에서 로그인이 꺼져 있으면 시험용 사용자) */
export async function bioUser(): Promise<{ id: string } | NextResponse> {
  if (!AUTH_ENABLED) {
    if (isDevStore()) return { id: DEV_USER_ID };
    return NextResponse.json({ error: "로그인 설정이 필요해요." }, { status: 500 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  try {
    await requireMember(user);
  } catch (e) {
    if (e instanceof UserFacingError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
  return { id: user.id };
}

/** 오류 → 한국어 안내 응답 */
export function fail(e: unknown, where: string) {
  if (e instanceof UserFacingError) return NextResponse.json({ error: e.message }, { status: 400 });
  console.error(`[bio] ${where}`, e);
  return NextResponse.json({ error: "문제가 생겼어요. 잠시 뒤에 다시 해 주세요." }, { status: 500 });
}
