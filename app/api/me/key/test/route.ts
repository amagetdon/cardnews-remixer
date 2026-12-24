import OpenAI from "openai";
import { NextResponse } from "next/server";
import { unseal } from "@/lib/secret-box";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { currentUser, supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** 저장된 내 OpenAI 키로 지금도 붙는지 확인 (모델 목록 조회 — 비용 없음). 키 자체는 돌려주지 않는다 */
export async function POST() {
  if (!AUTH_ENABLED) return NextResponse.json({ error: "로그인 기능이 꺼져 있어요." }, { status: 400 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const { data } = await supabaseAdmin().from("user_secrets").select("openai_key_enc").eq("user_id", user.id).maybeSingle();
  if (!data?.openai_key_enc) return NextResponse.json({ error: "저장된 키가 없어요. 먼저 키를 넣고 저장해 주세요." }, { status: 400 });
  let key: string;
  try {
    key = unseal(data.openai_key_enc);
  } catch {
    return NextResponse.json({ error: "저장된 키를 읽지 못했어요. 키를 다시 넣어 주세요." }, { status: 400 });
  }
  try {
    await new OpenAI({ apiKey: key, maxRetries: 0, timeout: 15_000 }).models.list();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg =
      e instanceof OpenAI.AuthenticationError
        ? "이 키로는 OpenAI에 연결이 안 돼요. 키가 지워졌거나 바뀌었을 수 있어요. 새 키를 넣어 주세요."
        : e instanceof OpenAI.RateLimitError
          ? "키는 맞는데 OpenAI 잔액이나 사용 한도가 부족해요. OpenAI 결제(Billing)에서 충전해 주세요."
          : "OpenAI 연결 확인 중 문제가 생겼어요. 잠시 뒤 다시 눌러 주세요.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
