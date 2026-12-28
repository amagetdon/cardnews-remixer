import { NextResponse } from "next/server";
import { UserFacingError } from "@/lib/errors";
import { hotRepo } from "@/lib/hot";
import { requireVideo, videoFail } from "@/lib/video/access";
import { makeTicket } from "@/lib/voice-ticket";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 맥이 켜질 때마다 바뀌는 주소를 voice-server 브랜치에 올려 둔다 (scripts 는 맥의 ~/donjakga-tts) */
async function serverUrl(): Promise<string> {
  if (process.env.VOICE_SERVER_URL) return process.env.VOICE_SERVER_URL;
  const r = await fetch(`https://raw.githubusercontent.com/${hotRepo}/voice-server/voice-server.json?t=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
  const url = r?.ok ? String(((await r.json().catch(() => null)) as { url?: string } | null)?.url ?? "") : "";
  return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url) ? url : "";
}

/** 돈작가 목소리를 쓸 수 있는 주소 + 10분짜리 이용권 */
export async function POST() {
  try {
    const user = await requireVideo();
    const url = await serverUrl();
    if (!url) throw new UserFacingError("지금은 돈작가 목소리가 쉬고 있어요. 'OpenAI 목소리'를 골라 주세요.");
    return NextResponse.json({ url, ticket: makeTicket(user?.id ?? "local") }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return videoFail(e, "voice-session");
  }
}
