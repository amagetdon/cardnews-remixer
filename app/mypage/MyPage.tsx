"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signedOut } from "@/lib/cloud-sync";
import { supabaseBrowser } from "@/lib/supabase/client";

type KeyState = {
  loggedIn: boolean;
  email?: string;
  member?: "active" | "blocked" | "none";
  plan?: string | null;
  expiresAt?: string | null;
  expired?: boolean;
  isAdmin?: boolean;
  hasPassword?: boolean;
  serverKey?: boolean;
  hasKey?: boolean;
  last4?: string | null;
  updatedAt?: string | null;
};

/** 한국 날짜 YYYY.M.D */
const dotDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${d.getUTCFullYear()}.${d.getUTCMonth() + 1}.${d.getUTCDate()}`;
};

/** 마이페이지 — 내 계정 + 이용 코드 + 로그아웃 (키·계정 연결은 /connect) */
export default function MyPage() {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [st, setSt] = useState<KeyState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const autoJoined = useRef(false);

  const load = async () => {
    const res = await fetch("/api/me/key");
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) return router.replace(`/login?next=${encodeURIComponent(`/mypage${window.location.search}`)}`);
    setSt(data);
  };
  useEffect(() => {
    if (sb) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 선물 안내(/thanks)에서 온 사람은 주소에 이용 코드가 붙어 있다 → 로그인만 하면 자동으로 등록
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get("invite");
    if (!st || !invite || autoJoined.current) return;
    autoJoined.current = true;
    window.history.replaceState(null, "", "/mypage");
    if (st.member !== "none") return;
    setCode(invite);
    void join(invite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);

  if (!sb) {
    return (
      <div className="card">
        <h1>마이페이지</h1>
        <p className="lead" style={{ margin: 0 }}>지금은 로그인 없이 쓰는 상태라 마이페이지가 없어요.</p>
      </div>
    );
  }
  if (!st) return <div className="loading"><div className="spinner" /></div>;

  async function join(value: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/me/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: value }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "확인하지 못했어요.");
      if (st?.member === "active" && data.plan !== "student") throw new Error("수강생 코드가 아니에요. 받은 수강생 코드를 다시 확인해 주세요.");
      setCode("");
      setToast(
        st?.member === "active"
          ? "수강생 코드 확인! 이제 기간 없이 계속 쓸 수 있어요."
          : data.plan === "student"
            ? "환영해요! 수강생은 기간 없이 쓸 수 있어요. 이제 API 연결에서 내 OpenAI API 키를 넣으면 바로 시작이에요."
            : `환영해요!${data.expiresAt ? ` ${dotDate(data.expiresAt)}까지 쓸 수 있어요.` : ""} 이제 API 연결에서 내 OpenAI API 키를 넣으면 바로 시작이에요.`,
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const logout = async () => {
    await sb.auth.signOut();
    signedOut();
    router.replace("/login");
  };

  return (
    <div>
      <h1>마이페이지</h1>
      <p className="lead">내 계정과 AI 설정을 관리해요.</p>

      {toast && <div className="notice notice-info" role="status">{toast}</div>}
      {error && <div className="notice notice-error" role="alert">{error}</div>}

      <section className="card stack">
        <h2 style={{ margin: 0 }}>내 계정</h2>
        <div className="kv"><span>이메일</span><b>{st.email}</b></div>
        <div className="kv">
          <span>이용 상태</span>
          <b>{st.isAdmin ? "관리자" : st.member === "active" ? "이용 중" : st.member === "blocked" ? "이용 중지" : st.expired ? "이용 기간 끝남" : "시크릿 코드 필요"}</b>
        </div>
        {!st.isAdmin && st.member === "active" && (
          <div className="kv">
            <span>이용 기간</span>
            <b>{st.plan === "student" ? "수강생 · 무제한" : st.expiresAt ? `${dotDate(st.expiresAt)}까지` : "기간 없음"}</b>
          </div>
        )}
        {st.isAdmin && <Link className="btn btn-primary" href="/admin">🔐 관리자 모드</Link>}
        {st.hasPassword && <Link className="btn btn-secondary" href="/mypage/password">🔑 비밀번호 바꾸기</Link>}
        <button className="btn btn-secondary" onClick={logout}>로그아웃</button>
      </section>

      {st.member === "blocked" && (
        <div className="notice notice-error">이용이 중지된 계정이에요. 운영자에게 문의해 주세요.</div>
      )}

      {st.member === "none" && (
        <section className="card stack">
          <h2 style={{ margin: 0 }}>시크릿 코드 넣기</h2>
          <p className="muted small" style={{ margin: 0 }}>
            {st.expired
              ? `이용 기간이 ${st.expiresAt ? `${dotDate(st.expiresAt)}에 ` : ""}끝났어요. 새로 받은 코드(수강생 코드)를 넣으면 다시 쓸 수 있어요.`
              : "돈작가 스튜디오는 초대받은 분만 무료로 쓸 수 있어요. 받은 시크릿 코드를 한 번만 넣어 주세요."}
          </p>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && code.trim() && join(code)}
            placeholder="예) DON-XXXXXX"
            autoComplete="off"
            spellCheck={false}
            style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}
          />
          <button className="btn btn-primary btn-block" onClick={() => join(code)} disabled={busy || !code.trim()}>
            {busy ? "확인 중…" : "코드 확인하고 시작하기"}
          </button>
        </section>
      )}

      {st.member === "active" && !st.isAdmin && st.plan !== "student" && st.expiresAt && (
        <details className="card">
          <summary>수강생 코드가 있나요? (무제한으로 바꾸기)</summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && code.trim() && join(code)}
              placeholder="수강생 코드"
              autoComplete="off"
              spellCheck={false}
              style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}
            />
            <button className="btn btn-primary btn-block" onClick={() => join(code)} disabled={busy || !code.trim()}>
              {busy ? "확인 중…" : "수강생 코드 넣기"}
            </button>
          </div>
        </details>
      )}

      {st.member === "active" && (
      <section className="card stack">
        <h2 style={{ margin: 0 }}>API 연결</h2>
        <p className="muted small" style={{ margin: 0 }}>
          OpenAI API 키(사진·영상 만들기)와 인스타그램 계정(자동 DM)은 <b>API 연결</b> 화면에서 한 번에 관리해요.
        </p>
        {st.hasKey ? (
          <div className="key-status ok">
            <span>✅ OpenAI 연결됨</span>
            <b>{st.serverKey ? "운영자 키" : `sk-…${st.last4}`}</b>
          </div>
        ) : (
          <div className="key-status">⚠️ 아직 OpenAI API 키가 없어요.</div>
        )}
        <Link className="btn btn-primary btn-block" href="/connect">API 연결로 가기 →</Link>
      </section>
      )}

      <div style={{ textAlign: "center" }}>
        <Link className="link-btn" href="/">← 사진 콘텐츠 만들기로</Link>
      </div>
    </div>
  );
}
