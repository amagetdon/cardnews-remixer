import AutodmSettings from "@/components/autodm/AutodmSettings";
import "../autodm.css";

export const metadata = { title: "자동 DM 관리자 설정 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page narrow">
      <AutodmSettings />
    </main>
  );
}
