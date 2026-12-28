"use client";

import { useEffect, useState } from "react";
import { HELPER_NAME, HELPER_VERSION, helperLogin, helperStatus, type HelperPlatform, type HelperStatus } from "@/lib/video/helper";

/**
 * API 연결 › 돈작가 도우미 (선택) — 설치 한 줄 + 연결 불 + 플랫폼 로그인.
 * 없어도 영상 만들기는 그대로 돼요(틱톡 자동 · 도우인 링크). 깔면 샤오홍슈·도우인 검색이 더해져요.
 */
export default function HelperCard() {
  const [st, setSt] = useState<HelperStatus | null | undefined>(undefined);
  const [os, setOs] = useState<"mac" | "win">("mac");
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://cardnews-remixer.vercel.app";
  const base = /^https:\/\//.test(origin) ? origin : "https://cardnews-remixer.vercel.app";
  const cmd = os === "mac" ? `curl -fsSL ${base}/helper/install.sh | bash` : `irm ${base}/helper/install.ps1 | iex`;

  useEffect(() => {
    setOs(/Win/i.test(navigator.platform || navigator.userAgent) ? "win" : "mac");
    let alive = true;
    const tick = async () => {
      const s = await helperStatus();
      if (alive) setSt(s);
    };
    void tick();
    const t = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const copy = async () => {
    await navigator.clipboard.writeText(cmd).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const login = async (p: HelperPlatform) => {
    setMsg(null);
    try {
      const r = await helperLogin(p);
      setMsg(`${r.message} — 로그인을 마치면 창이 저절로 뒤로 가요.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const on = !!st;
  const old = on && st!.version !== HELPER_VERSION;

  return (
    <section className="card stack" id="helper">
      <div className="cn-head">
        <h2>돈작가 도우미 <span className="muted small">(선택)</span></h2>
        <span className={`cn-badge ${on ? "ok" : "no"}`}>
          <span className={`hp-dot ${st === undefined ? "" : on ? "on" : "off"}`} aria-hidden /> {st === undefined ? "확인 중…" : on ? "연결됨" : "꺼져 있음"}
        </span>
      </div>
      <ul className="cn-uses" aria-label="어디에 쓰이나요">
        <li>영상 만들기 · 샤오홍슈에서 소스 찾기</li>
        <li>영상 만들기 · 도우인에서 소스 찾기</li>
      </ul>
      <p className="muted small" style={{ margin: 0 }}>
        내 컴퓨터에 까는 작은 프로그램이에요. 도우미 전용 크롬 창에 <b>한 번만 직접 로그인</b>해 두면, 영상 만들기 설정에서 <b>도우인·샤오홍슈에서도 찾기</b>를 켰을 때 그 창에서 같은 제품 영상을 찾아 받아 와요.
        로그인 정보는 <b>내 컴퓨터에만</b> 남고 돈작가 서버로 오지 않아요. 안 깔아도 틱톡 자동 찾기 · 도우인 링크 넣기는 그대로 돼요.
      </p>

      {on ? (
        <>
          {old && <div className="notice notice-info" style={{ margin: 0 }}>새 도우미가 나왔어요. 아래 설치 줄을 한 번 더 실행하면 바뀌어요.</div>}
          <div className="hp-logins">
            {(["xhs", "douyin", "tiktok"] as const).map((p) => (
              <div key={p} className={`key-status${st!.logins[p] ? " ok" : ""}`}>
                <span>{st!.logins[p] ? "✓" : "○"} {HELPER_NAME[p]}</span>
                <button className="btn btn-secondary btn-sm" onClick={() => void login(p)}>
                  {st!.logins[p] ? "다시 로그인" : "로그인하기"}
                </button>
              </div>
            ))}
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            <b>로그인하기</b>를 누르면 도우미 창이 떠요. 그 창에서 휴대폰 앱 QR 스캔이나 문자 인증으로 직접 로그인해 주세요. 퍼즐·확인 화면도 직접 풀어 주세요 (도우미는 대신 풀지 않아요).
          </p>
          {msg && <div className="notice notice-info" style={{ margin: 0 }}>{msg}</div>}
        </>
      ) : (
        <>
          <div className="hp-tabs" role="tablist">
            <button role="tab" aria-selected={os === "mac"} className={os === "mac" ? "on" : ""} onClick={() => setOs("mac")}>맥</button>
            <button role="tab" aria-selected={os === "win"} className={os === "win" ? "on" : ""} onClick={() => setOs("win")}>윈도우</button>
          </div>
          <ol className="hp-steps">
            <li>
              <b>{os === "mac" ? "터미널 열기" : "PowerShell 열기"}</b>
              <div className="hp-art" aria-hidden>
                {os === "mac" ? (
                  <div className="hp-spot"><span className="hp-key">⌘</span> + <span className="hp-key">스페이스</span> → <span className="hp-search">터미널</span> → <span className="hp-key">엔터</span></div>
                ) : (
                  <div className="hp-spot"><span className="hp-key">⊞ 시작</span> → <span className="hp-search">powershell</span> → <span className="hp-key">엔터</span></div>
                )}
              </div>
            </li>
            <li>
              <b>아래 한 줄을 복사해서 붙여 넣고 엔터</b>
              <div className="hp-term">
                <div className="hp-term-bar"><i /><i /><i /><span>{os === "mac" ? "터미널" : "PowerShell"}</span></div>
                <code>{os === "mac" ? "$ " : "PS> "}{cmd}</code>
              </div>
              <button className="btn btn-primary btn-block" onClick={copy}>{copied ? "✓ 복사했어요" : "설치 줄 복사하기"}</button>
              <p className="muted small" style={{ margin: 0 }}>
                {os === "mac" ? "비밀번호는 묻지 않아요. 필요한 프로그램(Node)도 저절로 받아요." : "‘실행 정책’ 질문이 나오면 Y 를 눌러 주세요. 필요한 프로그램(Node)도 저절로 받아요."}
              </p>
            </li>
            <li>
              <b>“✅ 설치 끝!”이 나오면 이 화면으로 돌아오기</b>
              <div className="hp-art" aria-hidden>
                <div className="hp-spot"><span className="hp-dot on" /> 위 불이 <b>초록</b>으로 바뀌면 연결 끝 — 컴퓨터를 켤 때마다 저절로 켜져요</div>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                크롬이 “로컬 네트워크의 기기에 접근” 허락을 물으면 <b>허용</b>을 눌러 주세요 (내 컴퓨터의 도우미와 말하려는 거예요).
              </p>
            </li>
          </ol>
          <details className="muted small">
            <summary>지우고 싶을 때</summary>
            <code style={{ display: "block", marginTop: 6, wordBreak: "break-all" }}>
              {os === "mac" ? `curl -fsSL ${base}/helper/install.sh | bash -s uninstall` : `$env:DONJAKGA_UNINSTALL=1; irm ${base}/helper/install.ps1 | iex`}
            </code>
          </details>
        </>
      )}
    </section>
  );
}
