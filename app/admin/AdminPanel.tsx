"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ShortformModeSection from "@/components/shortform/ShortformModeSection";

type Member = {
  id: string;
  email: string;
  provider: string;
  createdAt: string;
  lastSignIn: string | null;
  status: "admin" | "active" | "blocked" | "none" | "expired";
  plan: string | null;
  expiresAt: string | null;
  joinedAt: string | null;
  hasKey: boolean;
};
type Filter = "all" | "active" | "none" | "expired" | "blocked";
const FILTER_LABEL: Record<Filter, string> = { all: "전체", active: "이용 중", none: "코드 미입력", expired: "기간 끝남", blocked: "내보냄" };
const STATUS_LABEL: Record<Member["status"], string> = { admin: "관리자", active: "이용 중", none: "코드 미입력", expired: "기간 끝남", blocked: "내보냄" };
type Access = { inviteCode: string; inviteExpiresAt: string | null; studentCode: string };
/** 한국 날짜 (YYYY-MM-DD) */
const kstDate = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : "");
const dotDate = (iso: string | null) => kstDate(iso).replace(/-/g, ".");

const day = (iso: string | null) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 관리자 모드 — 시크릿 코드 관리 + 가입한 사람 관리(내보내기·다시 허용·삭제) */
export default function AdminPanel() {
  const [denied, setDenied] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [access, setAccess] = useState<Access>({ inviteCode: "", inviteExpiresAt: null, studentCode: "" });
  const [newCode, setNewCode] = useState("");
  const [newStudent, setNewStudent] = useState("");
  const [until, setUntil] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [ask, setAsk] = useState<{ id: string; action: "block" | "delete" } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const say = (m: string) => {
    setToast(m);
    setTimeout(() => setToast((t) => (t === m ? null : t)), 2500);
  };

  const load = async () => {
    const [mr, sr] = await Promise.all([fetch("/api/admin/members"), fetch("/api/admin/settings")]);
    if (!mr.ok) {
      const d = await mr.json().catch(() => ({}));
      setDenied(d.error || "관리자만 볼 수 있어요.");
      return;
    }
    setMembers((await mr.json()).members);
    if (sr.ok) {
      const a = (await sr.json()) as Access;
      setAccess(a);
      setUntil(kstDate(a.inviteExpiresAt));
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const saveCode = async (body: { target?: "invite" | "student"; code?: string; regenerate?: boolean; inviteExpiresAt?: string | null }) => {
    setError(null);
    const res = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || "저장하지 못했어요.");
    setAccess(d);
    setUntil(kstDate(d.inviteExpiresAt));
    if ("inviteExpiresAt" in body) return say(body.inviteExpiresAt ? `일반 코드 이용 마감을 ${dotDate(d.inviteExpiresAt)}로 정했어요.` : "일반 코드 이용 기간을 무제한으로 바꿨어요.");
    if (body.target === "student") setNewStudent("");
    else setNewCode("");
    say("코드를 바꿨어요. 이미 들어온 분들은 그대로 이용할 수 있어요.");
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(null), 2000);
    } catch {}
  };

  const act = async (id: string, action: "block" | "allow" | "student" | "delete") => {
    setError(null);
    const res = await fetch("/api/admin/members", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id, action }) });
    const d = await res.json().catch(() => ({}));
    setAsk(null);
    if (!res.ok) return setError(d.error || "처리하지 못했어요.");
    say(
      action === "block" ? "내보냈어요. 이제 이 계정은 만들기를 못 해요."
        : action === "allow" ? "다시 이용할 수 있게 했어요."
          : action === "student" ? "수강생(무제한)으로 바꿨어요."
            : "계정을 완전히 지웠어요.",
    );
    await load();
  };

  const counts = useMemo(() => {
    const c = { all: 0, active: 0, none: 0, expired: 0, blocked: 0 } as Record<Filter, number>;
    for (const m of members ?? []) {
      c.all++;
      if (m.status === "active" || m.status === "admin") c.active++;
      else c[m.status]++;
    }
    return c;
  }, [members]);

  const shown = (members ?? []).filter(
    (m) =>
      (filter === "all" || (filter === "active" ? m.status === "active" || m.status === "admin" : m.status === filter)) &&
      (!q.trim() || m.email.toLowerCase().includes(q.trim().toLowerCase())),
  );

  if (denied) {
    return (
      <div className="card">
        <h1>관리자 모드</h1>
        <p className="lead" style={{ margin: 0 }}>{denied}</p>
        <Link className="link-btn" href="/mypage">← 마이페이지로</Link>
      </div>
    );
  }
  if (!members) return <div className="loading"><div className="spinner" /></div>;

  return (
    <div>
      <h1>관리자 모드</h1>
      <p className="lead">시크릿 코드를 관리하고, 가입한 분들을 관리해요.</p>

      {toast && <div className="notice notice-info" role="status">{toast}</div>}
      {error && <div className="notice notice-error" role="alert">{error}</div>}

      <section className="card stack">
        <h2 style={{ margin: 0 }}>일반 시크릿 코드 · 기간제</h2>
        <p className="muted small" style={{ margin: 0 }}>
          이 코드로 들어온 분은 아래 마감일까지만 이용해요. 코드가 퍼졌으면 바꾸세요 — 이미 들어온 분들은 그대로 이용해요.
        </p>
        <div className="secret-code">
          <b>{access.inviteCode || "(없음)"}</b>
          <button className="btn btn-secondary btn-sm" onClick={() => copy(access.inviteCode)}>{copied === access.inviteCode && access.inviteCode ? "✓ 복사됨" : "복사"}</button>
        </div>
        <div className="kv"><span>이용 마감</span><b>{access.inviteExpiresAt ? `${dotDate(access.inviteExpiresAt)} 밤 11:59까지` : "무제한"}</b></div>
        <div className="key-row">
          <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} aria-label="이용 마감일" />
          <button className="btn btn-primary btn-sm" onClick={() => saveCode({ inviteExpiresAt: until || null })} disabled={until === kstDate(access.inviteExpiresAt)}>마감일 저장</button>
        </div>
        <div className="key-row">
          <input type="text" value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="새 코드 직접 정하기 (4자 이상)" autoComplete="off" style={{ textTransform: "uppercase" }} />
          <button className="btn btn-primary btn-sm" onClick={() => saveCode({ target: "invite", code: newCode })} disabled={newCode.trim().length < 4}>바꾸기</button>
        </div>
        <button className="btn btn-secondary" onClick={() => saveCode({ target: "invite", regenerate: true })}>🎲 새 코드 자동으로 만들기</button>
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>수강생 시크릿 코드 · 무제한</h2>
        <p className="muted small" style={{ margin: 0 }}>
          수강생에게만 주세요. 이 코드로 들어온 분은 기간 없이 계속 이용해요. 일반 코드로 들어온 분도 이 코드를 넣으면 무제한으로 바뀌어요.
        </p>
        <div className="secret-code">
          <b>{access.studentCode || "(없음)"}</b>
          {access.studentCode && (
            <button className="btn btn-secondary btn-sm" onClick={() => copy(access.studentCode)}>{copied === access.studentCode ? "✓ 복사됨" : "복사"}</button>
          )}
        </div>
        <div className="key-row">
          <input type="text" value={newStudent} onChange={(e) => setNewStudent(e.target.value)} placeholder="새 코드 직접 정하기 (4자 이상)" autoComplete="off" style={{ textTransform: "uppercase" }} />
          <button className="btn btn-primary btn-sm" onClick={() => saveCode({ target: "student", code: newStudent })} disabled={newStudent.trim().length < 4}>바꾸기</button>
        </div>
        <button className="btn btn-secondary" onClick={() => saveCode({ target: "student", regenerate: true })}>🎲 새 코드 자동으로 만들기</button>
      </section>

      <ShortformModeSection />

      <section className="card stack">
        <h2 style={{ margin: 0 }}>가입한 분들</h2>
        <div className="seg" role="tablist" aria-label="회원 상태">
          {(Object.keys(FILTER_LABEL) as Filter[]).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
              {FILTER_LABEL[f]} {counts[f]}
            </button>
          ))}
        </div>
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이메일로 찾기" autoComplete="off" />

        {shown.length === 0 ? (
          <p className="muted" style={{ textAlign: "center", margin: "16px 0" }}>해당하는 분이 없어요.</p>
        ) : (
          <div className="member-list">
            {shown.map((m) => (
              <div className="member" key={m.id}>
                <div className="member-main">
                  <b className="member-email">{m.email || "(이메일 없음)"}</b>
                  <span className={`member-badge s-${m.status}`}>{STATUS_LABEL[m.status]}</span>
                  {m.hasKey && <span className="member-badge s-key">키 등록</span>}
                  {m.plan === "student" && <span className="member-badge s-key">수강생 · 무제한</span>}
                </div>
                <div className="member-meta">
                  {m.provider === "google" ? "구글" : m.provider === "kakao" ? "카카오" : "이메일"} 가입 {day(m.createdAt)} · 마지막 접속 {day(m.lastSignIn)}
                  {(m.status === "active" || m.status === "expired") && m.plan !== "student" && (m.expiresAt ? ` · ${dotDate(m.expiresAt)}까지` : " · 기간 없음")}
                </div>
                {m.status !== "admin" && (
                  <div className="row">
                    {m.status === "blocked" ? (
                      <button className="btn btn-secondary btn-sm" onClick={() => act(m.id, "allow")}>다시 허용</button>
                    ) : (
                      <button className="btn btn-secondary btn-sm" onClick={() => setAsk({ id: m.id, action: "block" })}>내보내기</button>
                    )}
                    {m.status !== "blocked" && m.plan !== "student" && (
                      <button className="btn btn-secondary btn-sm" onClick={() => act(m.id, "student")}>수강생(무제한)으로</button>
                    )}
                    <button className="btn btn-secondary btn-sm" onClick={() => setAsk({ id: m.id, action: "delete" })}>계정 삭제</button>
                  </div>
                )}
                {ask?.id === m.id && (
                  <div className="notice notice-error" style={{ margin: "8px 0 0" }}>
                    <p style={{ margin: "0 0 10px" }}>
                      {ask.action === "block"
                        ? <><b>{m.email}</b>을(를) 내보낼까요? 로그인은 돼도 만들기를 못 해요. 나중에 '다시 허용'할 수 있어요.</>
                        : <><b>{m.email}</b> 계정을 완전히 지울까요? 저장한 키·템플릿도 함께 지워지고 되돌릴 수 없어요.</>}
                    </p>
                    <div className="row">
                      <button className="btn btn-secondary btn-sm" onClick={() => setAsk(null)}>아니요</button>
                      <button className="btn btn-primary btn-sm" onClick={() => act(m.id, ask.action)}>{ask.action === "block" ? "네, 내보낼게요" : "네, 지울게요"}</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
