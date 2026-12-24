import { NextResponse } from "next/server";
import { findTiktok } from "@/lib/video/tikwm";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 90;

/** 검색어 → 틱톡 공개 영상 후보 (점수 순). 받기는 /api/video/file 로 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as { en?: string[]; tags?: string[]; product?: string; duration?: number; only?: number };
    const clean = (a?: string[]) => (a ?? []).map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 5);
    const list = await findTiktok({ en: clean(b.en), tags: clean(b.tags).map((t) => t.replace(/[#\s]/g, "").toLowerCase()), product: String(b.product ?? ""), duration: Number(b.duration) || 20, only: Number.isInteger(b.only) ? b.only : undefined });
    return NextResponse.json({ videos: list });
  } catch (e) {
    return videoFail(e, "find");
  }
}
