import { NextResponse } from "next/server";
import { extractReel } from "@/lib/instagram";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 90;

/** 릴스 링크 → 영상 주소 + 캡션 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const { url } = ((await req.json().catch(() => ({}))) ?? {}) as { url?: string };
    const r = await extractReel(url ?? "");
    return NextResponse.json({ ...r, proxyUrl: `/api/video/file?u=${encodeURIComponent(r.videoUrl)}` });
  } catch (e) {
    return videoFail(e, "source");
  }
}
