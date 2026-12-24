import VideoTemplates from "@/components/video/VideoTemplates";
import "../../shortform/shortform.css";
import "../video.css";

export const metadata = { title: "영상 디자인 템플릿 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page">
      <VideoTemplates />
    </main>
  );
}
