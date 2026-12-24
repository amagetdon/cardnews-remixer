import { fetchCdnVideo, isInstagramCdn } from "@/lib/instagram";
import { fetchSourceVideo } from "@/lib/video/source-link";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 60;

/** 인스타 영상을 우리 주소로 넘겨준다 (브라우저가 장면을 캡처·녹화하려면 같은 출처여야 함) */
export async function GET(req: Request) {
  try {
    await requireVideo();
    const u = new URL(req.url).searchParams.get("u") ?? "";
    // 인스타 영상, 또는 소스 찾기에서 링크로 받은 틱톡·샤오홍슈·도우인 영상
    const res = isInstagramCdn(u) ? await fetchCdnVideo(u) : await fetchSourceVideo(u);
    return new Response(res.body, {
      headers: { "Content-Type": res.headers.get("content-type") ?? "video/mp4", "Cache-Control": "private, max-age=3600" },
    });
  } catch (e) {
    return videoFail(e, "file");
  }
}
