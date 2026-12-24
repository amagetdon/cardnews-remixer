import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { VOICES, speakLines, type VoiceId } from "@/lib/video/script";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 120;

/** 내레이션 줄들 → 줄마다 mp3(base64). 이용자 본인 OpenAI 키로만 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as { lines?: unknown; voice?: string };
    const lines = (Array.isArray(b.lines) ? b.lines : []).map((t) => String(t ?? "").trim().slice(0, 120)).filter(Boolean).slice(0, 41); // 한 줄씩 나눈 자막 40줄 + 댓글 안내 1줄
    if (!lines.length) return NextResponse.json({ error: "읽을 내레이션이 없어요." }, { status: 400 });
    const voice = (VOICES.find((v) => v.id === b.voice)?.id ?? "coral") as VoiceId;
    const key = await requestApiKey();
    const audio = await withApiKey(key, () => speakLines(lines, voice));
    return NextResponse.json({ audio });
  } catch (e) {
    return videoFail(e, "tts");
  }
}
