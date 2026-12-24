import HotBoard from "./HotBoard";

export const metadata = { title: "인기 게시물 · 돈작가 스튜디오" };

export default function HotPage() {
  return (
    <main className="page">
      <HotBoard />
    </main>
  );
}
