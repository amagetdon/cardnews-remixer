import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { reviewScenes } from "@/lib/video/writer";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 120;

type Body = { cuts?: { n: number; text: string; dataUrl: string }[]; candidates?: { t: number; dataUrl: string }[]; maxChars?: number };
const img = (s: unknown) => typeof s === "string" && s.startsWith("data:image/");

/** 굽고 나서 장면 점수 — 컷마다 말과 맞는지·화질·흐름 1~5, 낮으면 바꿀 후보 장면 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as Body;
    const cuts = (b.cuts ?? []).filter((c) => img(c.dataUrl)).slice(0, 40).map((c) => ({ n: Number(c.n) || 0, text: String(c.text ?? "").slice(0, 80), dataUrl: c.dataUrl }));
    const candidates = (b.candidates ?? []).filter((f) => img(f.dataUrl)).slice(0, 24).map((f) => ({ t: Number(f.t) || 0, dataUrl: f.dataUrl }));
    if (!cuts.length) return NextResponse.json({ scenes: [] });
    const key = await requestApiKey(); // 이용자 본인 키만
    const scenes = await withApiKey(key, () => reviewScenes(cuts, candidates, Math.max(8, Math.min(24, Number(b.maxChars) || 14))));
    return NextResponse.json({ scenes });
  } catch (e) {
    return videoFail(e, "review");
  }
}
