import AdminPanel from "./AdminPanel";

export const metadata = { title: "관리자 모드 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page">
      <AdminPanel />
    </main>
  );
}
