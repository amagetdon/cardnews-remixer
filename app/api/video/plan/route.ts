import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { makeVideoPlan } from "@/lib/video/script";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 120;

type Body = { frames?: { t: number; dataUrl: string }[]; caption?: string; keyword?: string; duration?: number; slots?: { start: number; end: number; y: number }[]; maxChars?: number };

/** 장면 캡처 + 캡션 → 상단 제목 + 내레이션(자막) + 캡션 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as Body;
    const frames = (b.frames ?? []).filter((f) => typeof f.dataUrl === "string" && f.dataUrl.startsWith("data:image/")).slice(0, 16);
    if (!frames.length) return NextResponse.json({ error: "영상 장면을 읽지 못했어요." }, { status: 400 });
    const key = await requestApiKey(); // 이용자 본인 키만 (운영자 키 대납 없음)
    const plan = await withApiKey(key, () =>
      makeVideoPlan({
        frames,
        caption: (b.caption ?? "").slice(0, 3000),
        keyword: (b.keyword ?? "").trim().slice(0, 20),
        duration: Math.max(1, Number(b.duration) || 10),
        maxChars: Number(b.maxChars) || undefined,
        slots: (b.slots ?? []).slice(0, 20).map((x) => ({ start: Number(x.start) || 0, end: Number(x.end) || 0, y: Number(x.y) || 0 })),
      }),
    );
    return NextResponse.json(plan);
  } catch (e) {
    return videoFail(e, "plan");
  }
}
