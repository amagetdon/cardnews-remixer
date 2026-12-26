import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { findOverlays } from "@/lib/video/writer";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 120;

type Body = { frames?: { t: number; dataUrl: string }[] };
const img = (s: unknown) => typeof s === "string" && s.startsWith("data:image/");

/** 원본 장면 사진들 → 편집으로 붙인 그래픽(화살표·이모지·로고 등) 자리. 글자 지우기 때 같이 지운다 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as Body;
    const frames = (b.frames ?? []).filter((f) => img(f.dataUrl)).slice(0, 24).map((f) => ({ t: Number(f.t) || 0, dataUrl: f.dataUrl }));
    if (!frames.length) return NextResponse.json({ frames: [] });
    const key = await requestApiKey(); // 이용자 본인 키만
    const out = await withApiKey(key, () => findOverlays(frames));
    const clamp = (v: number) => Math.max(0, Math.min(1000, Number(v) || 0));
    return NextResponse.json({
      frames: out
        .filter((f) => Number.isInteger(f.i) && f.i >= 0 && f.i < frames.length)
        .map((f) => ({
          t: frames[f.i].t,
          boxes: f.boxes
            .map((x) => ({ kind: String(x.kind).slice(0, 20), x: clamp(x.x), y: clamp(x.y), w: clamp(x.w), h: clamp(x.h) }))
            // 너무 큰 상자(화면 1/5 넘게)는 장면을 망가뜨리니 버린다
            .filter((x) => x.w > 3 && x.h > 3 && x.w * x.h <= 200_000),
        })),
    });
  } catch (e) {
    return videoFail(e, "overlays");
  }
}
