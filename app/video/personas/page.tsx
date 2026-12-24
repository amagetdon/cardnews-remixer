import VideoPersonas from "@/components/video/VideoPersonas";
import "../../shortform/shortform.css";
import "../video.css";

export const metadata = { title: "영상 페르소나 설정 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page">
      <VideoPersonas />
    </main>
  );
}
