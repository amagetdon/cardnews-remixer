"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { defaultConfig, type Account, type Automation } from "@/lib/autodm/types";
import AutomationEditor from "./AutomationEditor";
import { setLang, useLang, useT } from "@/lib/lang";

type Item = Automation & { lastError: string | null; lastSentAt: string | null };
type State = { ready: boolean; mock: boolean; admin?: boolean; accounts: Account[]; automations: Item[] };
type View = "list" | "account";

type T = (ko: string, en: string) => string;
const when = (iso: string, t: T) => {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return t("방금", "just now");
  if (diff < 3600) return t(`${Math.floor(diff / 60)}분 전`, `${Math.floor(diff / 60)} min ago`);
  if (diff < 86400) return t(`${Math.floor(diff / 3600)}시간 전`, `${Math.floor(diff / 3600)} h ago`);
  return new Date(iso).toLocaleDateString(t("ko-KR", "en-US"), { month: "short", day: "numeric" });
};

function summary(a: Automation, t: T): string {
  const c = a.config;
  const where =
    c.postScope === "all"
      ? t("모든 게시물", "All posts")
      : c.postScope === "next"
        ? a.enabled ? t("다음 올릴 게시물 (기다리는 중)", "Next post (waiting)") : t("다음 올릴 게시물", "Next post")
        : c.boundAt ? t("새로 올린 게시물", "Newly published post") : t(`게시물 ${c.mediaIds.length}개`, `${c.mediaIds.length} post(s)`);
  const any = c.matchMode === "any" || !c.keywords.length;
  const kw = `'${c.keywords.slice(0, 3).join("', '")}'`;
  const more = c.keywords.length > 3 ? c.keywords.length - 3 : 0;
  const what = any ? t("아무 댓글", "Any comment") : t(`${kw}${more ? ` 외 ${more}개` : ""} 댓글`, `Comments with ${kw}${more ? ` +${more}` : ""}`);
  return `${where} · ${what}`;
}

/** 자동 DM 탭 — [자동 DM] 목록·만들기 / [계정 관리] 인스타 연결 */
export default function AutoDmApp() {
  const router = useRouter();
  const params = useSearchParams();
  const t = useT();
  const lang = useLang();
  const [st, setSt] = useState<State | null>(null);
  const [view, setView] = useState<View>("list");
  const [editing, setEditing] = useState<Item | { copy: Item } | "new" | null>(null);
  const [toast, setToast] = useState<string | null>(params.get("connected") ? t(`@${params.get("connected")} 계정을 연결했어요!`, `Connected @${params.get("connected")}!`) : null);
  const [error, setError] = useState<string | null>(params.get("error"));
  const [askDelete, setAskDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/autodm/state");
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) return router.replace("/login?next=/autodm");
    if (!res.ok) {
      setError(data.error || t("불러오지 못했어요.", "Couldn't load."));
      setSt({ ready: false, mock: false, accounts: [], automations: [] });
      return;
    }
    setSt(data);
  }, [router]);

  useEffect(() => {
    void load();
    if (params.get("connected") || params.get("error")) router.replace("/autodm");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 만드는 중엔 다른 탭으로 갈 때 한 번 묻게 (사진 생성기와 같은 방식)
  useEffect(() => {
    if (editing) document.body.setAttribute("data-unsaved", "");
    else document.body.removeAttribute("data-unsaved");
    return () => document.body.removeAttribute("data-unsaved");
  }, [editing]);

  if (!st) return <div className="loading"><div className="spinner" /></div>;
  const accounts = st.accounts;

  if (editing && accounts.length) {
    const copy = editing !== "new" && "copy" in editing ? editing.copy : null;
    const a = editing === "new" ? null : "copy" in editing ? editing.copy : editing;
    const full = (x: Item) => ({ ...defaultConfig(), ...x.config, matchMode: x.config.matchMode ?? (x.config.keywords.length ? ("keywords" as const) : ("any" as const)) });
    return (
      <AutomationEditor
        accounts={accounts}
        initial={copy ? {
          // 전에 쓴 것 복사: 글·키워드·링크는 그대로, 게시물은 '다음 올릴 게시물'로 (같은 게시물에 DM 이 두 번 가지 않게)
          copyOf: copy.name, accountId: accounts.some((x) => x.id === copy.accountId) ? copy.accountId : accounts[0].id, name: `${copy.name} ${t("복사본", "copy")}`.slice(0, 60), enabled: true,
          config: { ...full(copy), postScope: "next", mediaIds: [], armedAt: null, boundAt: null },
        } : a ? { id: a.id, accountId: a.accountId, name: a.name, enabled: a.enabled, config: full(a) } : { accountId: accounts[0].id, name: "", enabled: true, config: lang === "en" ? { ...defaultConfig(), reply: "Sent you a DM! Please check 😊" } : defaultConfig() }}
        onDone={(saved) => {
          setEditing(null);
          setError(null);
          if (saved) {
            const waiting = (saved as { config?: { postScope?: string } }).config?.postScope === "next";
            setToast(
              !saved.enabled
                ? t(`'${saved.name}'을 꺼 둔 채로 저장했어요.`, `Saved '${saved.name}' (turned off).`)
                : waiting
                  ? t(`'${saved.name}' 자동 DM이 켜졌어요. 이제 다음 게시물을 올리면 자동으로 붙어서 DM을 보내요.`, `'${saved.name}' is on. It will attach to your next post and send DMs to commenters.`)
                  : t(`'${saved.name}' 자동 DM이 켜졌어요. 이제 댓글이 달리면 자동으로 보내요.`, `'${saved.name}' is on. New comments will now get a DM automatically.`),
            );
          }
          void load();
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  const toggle = async (a: Item) => {
    setError(null);
    const res = await fetch(`/api/autodm/automations/${a.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !a.enabled }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setError(data.error || t("바꾸지 못했어요.", "Couldn't update."));
    void load();
  };
  const remove = async (id: string) => {
    await fetch(`/api/autodm/automations/${id}`, { method: "DELETE" });
    setAskDelete(null);
    setToast(t("자동 DM을 지웠어요.", "Automation deleted."));
    void load();
  };
  const disconnect = async (id: string) => {
    await fetch(`/api/autodm/accounts/${id}`, { method: "DELETE" });
    setToast(t("연결을 끊었어요. 다시 연결하면 만든 자동 DM이 그대로 돌아와요.", "Disconnected. Reconnect any time and your automations come back."));
    void load();
  };

  return (
    <div>
      <div className="adm-title-row">
        <h1>{t("자동 DM", "Auto DM")}</h1>
        <button type="button" className="btn btn-secondary btn-sm adm-lang" onClick={() => setLang(lang === "en" ? "ko" : "en")}>
          {lang === "en" ? "한국어" : "English"}
        </button>
      </div>
      <p className="lead">{t("댓글을 남긴 사람에게 DM을 자동으로 보내 드려요.", "Automatically send a DM to people who comment on your Instagram posts.")}</p>
      {st.admin && <a className="adm-admin-link" href="/autodm/settings">{t("⚙️ 관리자 설정 (인스타 앱 정보)", "⚙️ Admin settings")}</a>}

      {toast && <div className="notice notice-info" role="status">{toast}</div>}
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {st.mock && <div className="notice notice-info">{t("🧪 시험 모드 — 가짜 계정·가짜 게시물이에요. 실제 인스타에는 아무것도 보내지 않아요.", "🧪 Test mode — fake account and posts. Nothing is sent to Instagram.")}</div>}

      {!accounts.length ? (
        <ConnectCard ready={st.ready} />
      ) : (
        <>
          <div className="seg seg-big" role="tablist">
            {([["list", t("자동 DM", "Automations")], ["account", t("계정 관리", "Account")]] as [View, string][]).map(([v, label]) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>
                {label}
              </button>
            ))}
          </div>

          {view === "list" && (
            <>
              <button type="button" className="btn btn-primary btn-huge" onClick={() => setEditing("new")} style={{ marginBottom: 20 }}>
                {t("+ 새 자동 DM 만들기", "+ Create new auto DM")}
              </button>

              {!st.automations.length && (
                <div className="card adm-empty">
                  <p><b>{t("아직 만든 자동 DM이 없어요.", "No automations yet.")}</b></p>
                  <p className="muted">{t("예) 사진에 \"나도\" 남겨주시면 DM으로 제품 정보 보내드려요!", "e.g. Comment \"me\" and we'll DM you the product link!")}</p>
                </div>
              )}

              {st.automations.map((a) => (
                <article key={a.id} className={`card adm-item${a.enabled ? "" : " off"}`}>
                  <div className="adm-item-head">
                    <div className="adm-item-title">
                      <b>{a.name}</b>
                      <span className="muted small">
                        {summary(a, t)}
                        {accounts.length > 1 ? ` · @${accounts.find((x) => x.id === a.accountId)?.username}` : ""}
                      </span>
                    </div>
                    <button type="button" className={`adm-switch${a.enabled ? " on" : ""}`} role="switch" aria-checked={a.enabled} onClick={() => toggle(a)}>
                      <span />
                      {a.enabled ? t("켜짐", "On") : t("꺼짐", "Off")}
                    </button>
                  </div>
                  <p className="adm-item-nums">
                    {t("보낸 DM", "DMs sent")} <b>{a.sentCount.toLocaleString()}</b>{a.lastSentAt ? ` · ${t("마지막", "last")} ${when(a.lastSentAt, t)}` : ""}
                  </p>
                  {a.lastError && <div className="notice notice-error adm-item-err">{t("최근 발송 실패:", "Last send failed:")} {a.lastError}</div>}
                  <div className="row">
                    <button type="button" className="btn btn-secondary" onClick={() => setEditing(a)}>{t("수정", "Edit")}</button>
                    <button type="button" className="btn btn-secondary adm-copy" onClick={() => { setToast(null); setEditing({ copy: a }); window.scrollTo({ top: 0 }); }}>{t("복사해서 새로 만들기", "Duplicate")}</button>
                    {askDelete === a.id ? (
                      <>
                        <button type="button" className="btn btn-secondary" onClick={() => setAskDelete(null)}>{t("취소", "Cancel")}</button>
                        <button type="button" className="btn adm-danger" onClick={() => remove(a.id)}>{t("정말 지우기", "Delete")}</button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-secondary" onClick={() => setAskDelete(a.id)}>{t("지우기", "Delete")}</button>
                    )}
                  </div>
                </article>
              ))}
            </>
          )}

          {view === "account" && (
            <section className="card stack">
              <h2 style={{ margin: 0 }}>{t("연결한 인스타그램 계정", "Connected Instagram accounts")}</h2>
              {accounts.map((a) => (
                <div key={a.id} className="adm-acct">
                  {a.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.picture} alt="" />
                  ) : (
                    <span className="adm-ava">{a.username.slice(0, 1).toUpperCase()}</span>
                  )}
                  <div>
                    <b>@{a.username}</b>
                    <span className="small muted">{a.status === "active" ? `${t("연결됨", "Connected")} · ${when(a.connectedAt, t)}` : t("연결이 만료됐어요 — 다시 연결해 주세요", "Connection expired — please reconnect")}</span>
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => disconnect(a.id)}>{t("연결 끊기", "Disconnect")}</button>
                </div>
              ))}
              <a className="btn btn-secondary" href="/api/autodm/connect">{t("+ 다른 계정 연결 / 다시 연결", "+ Connect another account / reconnect")}</a>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ConnectCard({ ready }: { ready: boolean }) {
  const t = useT();
  const en = useLang() === "en";
  return (
    <section className="card">
      <span className="eyebrow">{t("시작하기", "Get started")}</span>
      <h2>{t("내 인스타그램 계정을 연결해 주세요", "Connect your Instagram account")}</h2>
      {en ? (
        <ol className="adm-steps">
          <li>Use an Instagram <b>professional account</b> (Business or Creator).</li>
          <li>Instagram app › Settings › Messages and story replies › Message requests › Connected tools › turn on <b>Allow access to messages</b>.</li>
          <li>Tap the button below → log in with Instagram (or Facebook) → <b>choose the Instagram account</b> → allow all permissions.</li>
        </ol>
      ) : (
        <ol className="adm-steps">
          <li><b>프로페셔널 계정</b>이어야 해요 — 인스타 앱 › 설정 › 계정 유형 및 도구 › <b>프로페셔널 계정으로 전환</b> (무료)</li>
          <li>인스타 앱 › 설정 › 메시지 및 스토리 답장 › 메시지 요청 › 연결된 도구 › <b>&apos;메시지 액세스 허용&apos; 켜기</b></li>
          <li>아래 버튼 → 인스타그램(또는 페이스북)으로 로그인 → 연결할 <b>인스타 계정 선택</b> → 모든 권한 허용</li>
        </ol>
      )}
      {ready ? (
        <a className="btn btn-primary btn-huge" href="/api/autodm/connect">{t("인스타그램 연결하기", "Connect Instagram")}</a>
      ) : (
        <div className="notice notice-error" style={{ margin: 0 }}>{t("운영자가 아직 인스타그램 연결 설정을 마치지 않았어요.", "The Instagram connection isn't set up yet.")}</div>
      )}
      <p className="small muted" style={{ margin: "12px 0 0" }}>{t("비밀번호는 돈작가에 저장되지 않아요. 연결은 언제든 끊을 수 있어요.", "We never store your password. You can disconnect at any time.")}</p>
    </section>
  );
}
