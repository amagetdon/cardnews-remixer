import BioEditor from "@/components/bio/BioEditor";
import "@/components/bio/bio-view.css";
import "./bio.css";

export const metadata = { title: "내 페이지 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page bio-page">
      <BioEditor />
    </main>
  );
}
