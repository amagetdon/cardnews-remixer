import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { UserFacingError } from "@/lib/errors";
import { requireMember } from "@/lib/members";
import { errorStatus, friendlyError } from "@/lib/openai";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { currentUser } from "@/lib/supabase/server";
import { NeedLoginError, statusOf } from "@/lib/user-key";

/**
 * 영상 만들기 API 를 쓸 수 있는 사람 — 사진 만들기와 똑같이 로그인 + 이용 코드 등록한 회원.
 * AI(대본·목소리)는 각자 마이페이지에 넣은 OpenAI 키로만 돈다 (requestApiKey, 운영자 키 대납 없음).
 */
export async function requireVideo(): Promise<User | null> {
  if (!AUTH_ENABLED) return null;
  const user = await currentUser();
  if (!user) throw new NeedLoginError("로그인이 필요해요. 오른쪽 위 '로그인'을 눌러 주세요.");
  await requireMember(user);
  return user;
}

export function videoFail(e: unknown, where: string) {
  if (!(e instanceof UserFacingError)) console.error(`[video/${where}]`, e);
  const status = e instanceof UserFacingError ? statusOf(e, 400) : errorStatus(e);
  return NextResponse.json({ error: friendlyError(e) }, { status });
}
