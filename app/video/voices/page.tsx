import VideoVoices from "@/components/video/VideoVoices";
import "../../shortform/shortform.css";
import "../video.css";

export const metadata = { title: "목소리 선택 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page">
      <VideoVoices />
    </main>
  );
}
