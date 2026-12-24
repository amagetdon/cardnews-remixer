import { NextResponse } from "next/server";
import { tiktokHd } from "@/lib/video/tikwm";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 30;

/** 찾은 틱톡 영상의 고화질 주소 (tikwm hd=1). 없으면 null */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const { url } = ((await req.json().catch(() => ({}))) ?? {}) as { url?: string };
    if (!/^https:\/\/www\.tiktok\.com\/(@[\w.-]+\/)?video\/\d+$/.test(url ?? "")) return NextResponse.json({ hdplay: null });
    return NextResponse.json(await tiktokHd(url!));
  } catch (e) {
    return videoFail(e, "hd");
  }
}
