import "@/components/bio/bio-view.css";

export default function NotFound() {
  return (
    <main className="bio-public" style={{ display: "grid", placeItems: "center", background: "#fff", padding: 24, textAlign: "center" }}>
      <div>
        <h1 style={{ fontSize: "1.3rem" }}>페이지를 찾을 수 없어요</h1>
        <p className="muted">주소가 바뀌었거나 아직 만들지 않은 페이지예요.</p>
        <a className="btn btn-primary" href="/">돈작가 스튜디오로 가기</a>
      </div>
    </main>
  );
}
