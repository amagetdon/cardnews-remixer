import ConnectApp from "./ConnectApp";
import "./connect.css";

export const metadata = { title: "API 연결 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page narrow">
      <ConnectApp />
    </main>
  );
}
