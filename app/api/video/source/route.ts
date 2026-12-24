import { NextResponse } from "next/server";
import { extractReel, fetchCdnVideo, parseShortcode } from "@/lib/instagram";
import { storedReelVideo } from "@/lib/reels";
import { requireVideo, videoFail } from "@/lib/video/access";
import { platformOf, readSourceLink } from "@/lib/video/source-link";

export const runtime = "nodejs";
export const maxDuration = 90;

/** 릴스 링크 → 영상 주소 + 캡션 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const { url } = ((await req.json().catch(() => ({}))) ?? {}) as { url?: string };
    // 소스 찾기: 틱톡·샤오홍슈·도우인 링크 (공개로 받아지는 것만)
    if (platformOf(url ?? "")) {
      const s = await readSourceLink(url ?? "");
      return NextResponse.json({ ...s, proxyUrl: `/api/video/file?u=${encodeURIComponent(s.videoUrl)}` });
    }
    // 1) 인기 영상에서 고른 릴스면 수집 때 받아 둔 영상 주소부터 (음악 들어간 릴스도 됨)
    let r: { videoUrl: string; caption: string } | null = null;
    try {
      const stored = await storedReelVideo(parseShortcode(url ?? ""));
      if (stored) {
        const head = await fetchCdnVideo(stored.videoUrl).catch(() => null);
        if (head?.ok) {
          void head.body?.cancel();
          r = stored;
        }
      }
    } catch {}
    // 2) 아니면 링크에서 직접 (임베드 → GraphQL → r.jina.ai)
    r ??= await extractReel(url ?? "");
    return NextResponse.json({ ...r, proxyUrl: `/api/video/file?u=${encodeURIComponent(r.videoUrl)}` });
  } catch (e) {
    return videoFail(e, "source");
  }
}
