import { Suspense } from "react";
import VideoApp from "@/components/video/VideoApp";
import "../shortform/shortform.css";
import "./video.css";

export const metadata = { title: "영상 콘텐츠 만들기 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page">
      <Suspense>
        <VideoApp />
      </Suspense>
    </main>
  );
}
