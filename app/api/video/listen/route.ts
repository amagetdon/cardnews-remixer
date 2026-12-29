import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { hasNarration } from "@/lib/video/listen";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 120;

/** 원본 소리(16kHz 모노 wav) → 말로 설명하는 영상인지, 소리·자막만 있는 영상인지 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const f = await req.formData();
    const wav = f.get("wav");
    if (!(wav instanceof File) || !wav.size || wav.size > 4_000_000) return NextResponse.json({ error: "소리를 읽지 못했어요." }, { status: 400 });
    const seconds = Math.min(120, Math.max(1, Number(f.get("seconds")) || 1));
    const key = await requestApiKey(); // 이용자 본인 키만
    return NextResponse.json(await withApiKey(key, () => hasNarration(wav, seconds, String(f.get("caption") ?? ""))));
  } catch (e) {
    return videoFail(e, "listen");
  }
}
