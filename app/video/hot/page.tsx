import HotReels from "@/components/video/HotReels";
import "../video.css";

export const metadata = { title: "인기 게시물 (영상) · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page">
      <HotReels />
    </main>
  );
}
