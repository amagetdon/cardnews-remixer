"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import KeyGuide from "../mypage/KeyGuide";
import HelperCard from "./HelperCard";
import { supabaseBrowser } from "@/lib/supabase/client";

type KeyState = {
  loggedIn: boolean;
  member?: "active" | "blocked" | "none";
  serverKey?: boolean;
  hasKey?: boolean;
  last4?: string | null;
  updatedAt?: string | null;
};
type IgAccount = { id: string; username: string; status: "active" | "expired" | "disconnected" };
type DmState = { ready: boolean; accounts: IgAccount[] } | null;

/**
 * API 연결 — 기능마다 필요한 키·연결을 한 곳에서.
 * 모든 AI 요금은 각자 넣은 본인 키로만 나간다 (운영자 키 대납·무료 체험 없음).
 *  - OpenAI API 키: 사진 만들기(각색·AI 새 사진·글 채우기) + 영상 만들기(대본·목소리)
 *  - 인스타그램 계정 연결: 자동 DM (인스타 로그인으로 연결 — 키를 직접 넣지 않음)
 */
export default function ConnectApp() {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [st, setSt] = useState<KeyState | null>(null);
  const [dmShow, setDmShow] = useState(false);
  const [dm, setDm] = useState<DmState>(null);
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "test" | "delete">(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  const load = async () => {
    const res = await fetch("/api/me/key");
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) return router.replace("/login?next=/connect");
    setSt(data);
  };
  useEffect(() => {
    if (!sb) return;
    void load();
    fetch("/api/autodm/visible")
      .then((r) => (r.ok ? r.json() : { show: false }))
      .then(async (d: { show?: boolean }) => {
        if (!d.show) return;
        setDmShow(true);
        const r = await fetch("/api/autodm/state");
        setDm(r.ok ? await r.json() : { ready: false, accounts: [] });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!sb) {
    return (
      <div className="card">
        <h1>API 연결</h1>
        <p className="lead" style={{ margin: 0 }}>지금은 로그인 없이 쓰는 상태라 API 연결 화면이 없어요.</p>
      </div>
    );
  }
  if (!st) return <div className="loading"><div className="spinner" /></div>;

  const run = async (kind: "save" | "test" | "delete", fn: () => Promise<string>) => {
    setError(null);
    setToast(null);
    setBusy(kind);
    try {
      setToast(await fn());
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const call = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "잠시 뒤 다시 눌러 주세요.");
    return data;
  };
  const save = () =>
    run("save", async () => {
      await call("/api/me/key", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
      setKey("");
      setShow(false);
      return "연결 확인 완료! 이제 사진·영상을 만들 수 있어요.";
    });
  const test = () =>
    run("test", async () => {
      await call("/api/me/key/test", { method: "POST" });
      return "✅ 연결 테스트 통과 — 저장된 키로 OpenAI에 잘 붙어요.";
    });
  const remove = () =>
    run("delete", async () => {
      await call("/api/me/key", { method: "DELETE" });
      setAskDelete(false);
      return "키를 지웠어요.";
    });

  const ownKey = !!st.hasKey && !st.serverKey;
  const igActive = dm?.accounts.filter((a) => a.status === "active") ?? [];

  return (
    <div>
      <h1>API 연결</h1>
      <p className="lead">만들기에 필요한 키와 계정을 여기서 한 번만 연결해요. 요금은 <b>내 계정</b>에서만 나가요.</p>

      {toast && <div className="notice notice-info" role="status">{toast}</div>}
      {error && <div className="notice notice-error" role="alert">{error}</div>}

      <ul className="cn-summary" aria-label="연결 상태 한눈에">
        <li>
          <span>OpenAI API 키 <span className="muted small">· 사진 만들기 · 영상 만들기</span></span>
          <b>{st.hasKey ? "✅ 연결됨" : "⚠️ 미연결"}</b>
        </li>
        {dmShow && (
          <li>
            <span>인스타그램 계정 <span className="muted small">· 자동 DM</span></span>
            <b>{igActive.length ? "✅ 연결됨" : "⚠️ 미연결"}</b>
          </li>
        )}
      </ul>

      {st.member !== "active" ? (
        <div className="notice notice-info">
          <p style={{ margin: "0 0 12px" }}><b>먼저 시크릿 코드를 넣어야 키를 연결할 수 있어요.</b></p>
          <Link className="btn btn-primary" href="/mypage">마이페이지에서 코드 넣기</Link>
        </div>
      ) : (
        <section className="card stack">
          <div className="cn-head">
            <h2>OpenAI API 키</h2>
            <span className={`cn-badge ${st.hasKey ? "ok" : "no"}`}>{st.hasKey ? "✅ 연결됨" : "⚠️ 미연결"}</span>
          </div>
          <ul className="cn-uses" aria-label="어디에 쓰이나요">
            <li>사진 만들기 · 각색</li>
            <li>사진 만들기 · AI 새 사진</li>
            <li>영상 만들기 · 대본</li>
            <li>영상 만들기 · 목소리(TTS)</li>
          </ul>
          <p className="muted small" style={{ margin: 0 }}>
            키 하나로 사진·영상 만들기를 다 써요. 키는 암호화해서 저장하고, 화면에는 끝 4자리만 보여요.
          </p>

          {st.serverKey ? (
            <div className="key-status ok">
              <span>✓ 관리자 — 운영자 키 사용 중</span>
              <b>따로 안 넣어도 돼요</b>
            </div>
          ) : st.hasKey ? (
            <div className="key-status ok">
              <span>✓ 저장된 키</span>
              <b>sk-…{st.last4}</b>
            </div>
          ) : (
            <div className="key-status">아직 키가 없어요. 아래에 넣으면 바로 쓸 수 있어요.</div>
          )}

          {ownKey && (
            <div className="cn-test">
              <button className="btn btn-secondary" onClick={test} disabled={!!busy}>
                {busy === "test" ? "확인 중…" : "연결 테스트"}
              </button>
              <span className="muted small">저장된 키로 OpenAI에 붙어 봐요 (요금 안 나가요)</span>
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="api-key">{st.hasKey ? "새 키로 바꾸기" : "API 키 붙여 넣기"}</label>
            <div className="key-row">
              <input
                id="api-key"
                type={show ? "text" : "password"}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && key.trim() && !busy && save()}
                placeholder="sk-로 시작하는 키"
                autoComplete="off"
                spellCheck={false}
              />
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => setShow((v) => !v)}>{show ? "숨기기" : "보기"}</button>
            </div>
          </div>
          <button className="btn btn-primary btn-block" onClick={save} disabled={!!busy || !key.trim()}>
            {busy === "save" ? "연결 확인 중…" : "연결 확인하고 저장"}
          </button>
          {ownKey && !askDelete && (
            <button className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => setAskDelete(true)}>저장된 키 지우기</button>
          )}
          {askDelete && (
            <div className="notice notice-error" style={{ margin: 0 }}>
              <p style={{ margin: "0 0 12px" }}>키를 지우면 다시 넣기 전까지 사진·영상 만들기를 못 해요. 지울까요?</p>
              <div className="row">
                <button className="btn btn-secondary" onClick={() => setAskDelete(false)}>아니요</button>
                <button className="btn btn-primary" onClick={remove} disabled={!!busy}>네, 지울래요</button>
              </div>
            </div>
          )}

          {!st.serverKey && <KeyGuide open={!st.hasKey} />}
        </section>
      )}

      {dmShow && st.member === "active" && (
        <section className="card stack">
          <div className="cn-head">
            <h2>인스타그램 계정</h2>
            <span className={`cn-badge ${igActive.length ? "ok" : "no"}`}>{igActive.length ? "✅ 연결됨" : "⚠️ 미연결"}</span>
          </div>
          <ul className="cn-uses" aria-label="어디에 쓰이나요">
            <li>자동 DM · 댓글 키워드 → DM 보내기</li>
          </ul>
          <p className="muted small" style={{ margin: 0 }}>
            키를 직접 넣지 않아요. <b>인스타그램 로그인</b>으로 내 프로페셔널(비즈니스·크리에이터) 계정을 연결하면 끝이에요.
          </p>
          {dm === null ? (
            <div className="key-status">연결 상태를 불러오는 중…</div>
          ) : dm.accounts.length ? (
            dm.accounts.map((a) => (
              <div key={a.id} className={`key-status${a.status === "active" ? " ok" : ""}`}>
                <span>{a.status === "active" ? "✓ 연결됨" : "⚠️ 다시 연결 필요"}</span>
                <b>@{a.username}</b>
              </div>
            ))
          ) : (
            <div className="key-status">아직 연결한 계정이 없어요.</div>
          )}
          <ol className="muted small" style={{ margin: 0, paddingLeft: 18 }}>
            <li>인스타그램 앱 › 설정 › 계정 유형에서 <b>프로페셔널 계정</b>으로 바꿔 두기 (무료)</li>
            <li>아래 <b>인스타그램 연결하기</b>를 누르고 로그인 → 권한 허용</li>
            <li>자동 DM 화면으로 돌아오면 연결 끝</li>
          </ol>
          {dm && !dm.ready ? (
            <div className="notice notice-info" style={{ margin: 0 }}>자동 DM 연결 준비 중이에요. 관리자 설정이 끝나면 연결할 수 있어요.</div>
          ) : (
            <a className="btn btn-primary btn-block" href="/api/autodm/connect">
              {dm?.accounts.length ? "다른 계정 연결하기 / 다시 연결" : "인스타그램 연결하기"}
            </a>
          )}
          <Link className="link-btn" style={{ alignSelf: "flex-start" }} href="/autodm">자동 DM 화면으로 →</Link>
        </section>
      )}

      {st.member === "active" && <HelperCard />}

      <div style={{ textAlign: "center" }}>
        <Link className="link-btn" href="/mypage">← 마이페이지로</Link>
      </div>
    </div>
  );
}
