"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DIRTY_ATTR } from "@/components/SiteNav";
import { analyzeVideo, loadVideo, postJson, type Box, type Overlay } from "@/lib/shortform/client";
import { decodeClips, fitLines, renderVideo } from "@/lib/video/render";
import { concatVideos, sourceThumb } from "@/lib/video/concat";
import { CTA_SECONDS, VOICES, type Line, type SearchTerms, type VideoPlan } from "@/lib/video/shared";
import ProgressPanel, { useProgress, type ProgressConfig } from "@/components/ProgressPanel";

type StepKey = "fetch" | "join" | "analyze" | "terms" | "script" | "voice" | "render" | "finish";
/** 영상 각색 단계 — 사진 만들기와 같은 '만드는 중' 화면. weight=전체 %에서 몫, expect=보통 걸리는 초(서버 기다리는 단계만 씀) */
const VIDEO_PROGRESS: ProgressConfig<StepKey> = {
  order: ["fetch", "join", "analyze", "terms", "script", "voice", "render", "finish"],
  meta: {
    fetch: { label: "영상 가져오기", doing: "인스타그램에서 원본 영상을 내려받는 중", title: "영상을 가져오고 있어요", weight: 12, expect: 0 },
    join: { label: "소스 이어 붙이기", doing: "고른 소스 영상을 순서대로 이어 붙이는 중 (영상 길이만큼 걸려요)", title: "소스를 이어 붙이고 있어요", weight: 20, expect: 0 },
    terms: { label: "검색어 만들기", doing: "제품을 알아보고 한국어·중국어·영어 검색어를 만드는 중", title: "검색어를 만들고 있어요", weight: 30, expect: 10 },
    analyze: { label: "영상 분석", doing: "장면을 살펴보고 원본 글자 자리를 찾는 중", title: "영상을 분석하고 있어요", weight: 12, expect: 0 },
    script: { label: "새 대본 쓰기", doing: "장면에 맞춰 새 대본·자막을 쓰는 중", title: "새 대본을 쓰고 있어요", weight: 20, expect: 15 },
    voice: { label: "목소리 만들기", doing: "대본을 AI 목소리로 읽히는 중", title: "AI 목소리를 만들고 있어요", weight: 16, expect: 12 },
    render: { label: "자막 입히기", doing: "자막·목소리를 영상에 입혀 굽는 중 (영상 길이만큼 걸려요)", title: "완성 영상을 굽고 있어요", weight: 36, expect: 0 },
    finish: { label: "마무리", doing: "저장할 파일을 준비하는 중", title: "거의 다 됐어요", weight: 4, expect: 1 },
  },
};
/** 멈춘 단계별 '어떻게 고치나' */
const FIX: Record<StepKey, string> = {
  fetch: "링크가 맞는지, 공개 계정의 릴스인지 확인해 주세요. 계속 안 되면 '영상 파일 직접 올리기'로 올려 주세요.",
  analyze: "영상 파일이 깨졌거나 너무 길 수 있어요. 90초 이하의 다른 영상으로 다시 해 주세요.",
  join: "만드는 동안 이 탭을 켜 두세요. 계속 안 되면 소스를 하나만 골라 보세요.",
  terms: "API 연결에서 OpenAI 키가 연결돼 있는지 확인해 주세요. 검색어는 아래 칸에 직접 써도 돼요.",
  script: "API 연결에서 OpenAI 키가 연결돼 있는지, OpenAI 잔액이 남아 있는지 확인해 주세요.",
  voice: "API 연결에서 OpenAI 키·잔액을 확인하거나, 'AI 목소리'를 끄고 다시 각색해 보세요.",
  render: "만드는 동안 이 탭을 다른 탭으로 바꾸거나 화면을 끄면 멈춰요. 이 탭을 켜 둔 채로 다시 눌러 주세요.",
  finish: "다시 한 번 눌러 주세요.",
};
/** 플랫폼 검색 — 새 탭으로 연다 (검색·로그인·로봇 확인은 사용자 브라우저에서) */
const SEARCH: { key: string; label: string; langs: ("ko" | "zh" | "en")[]; url: (q: string) => string }[] = [
  { key: "tiktok", label: "틱톡", langs: ["en", "zh", "ko"], url: (q) => `https://www.tiktok.com/search/video?q=${encodeURIComponent(q)}` },
  { key: "xhs", label: "샤오홍슈", langs: ["zh"], url: (q) => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(q)}&type=51` },
  { key: "douyin", label: "도우인", langs: ["zh"], url: (q) => `https://www.douyin.com/search/${encodeURIComponent(q)}?type=video` },
];
const OPT_KEY = "video.options.v1";
type Options = { keyword: string; voice: string; narration: boolean; ad: boolean };
const DEFAULT_OPT: Options = { keyword: "", voice: "coral", narration: true, ad: true };

/** 소스 찾기에서 넣은 영상 하나 */
type Src = { id: string; src: string; name: string; thumb: string; duration: number };

type Made = {
  src: string;
  plan: VideoPlan;
  boxes: Box[];
  duration: number;
  url: string;
  ext: string;
};

/**
 * 영상 만들기 — 릴스 링크 하나(또는 인기 영상에서 고르기) → 버튼 한 번 → 완성 영상.
 * 안에서 하는 일 (타임투쇼핑 STUDIO 흐름을 한 번에): 영상 받기 → 원본 글자 자리 찾기 → 대본(자막) 쓰기 → AI 목소리 → 굽기.
 * 전부 이 웹에서 끝난다 (설치할 프로그램·확장 없음). 굽기는 브라우저에서 한다.
 */
export default function VideoApp() {
  const params = useSearchParams();
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  // 화면: 주소 넣기(home) / 직접 올리기(manual) — 사진 만들기와 같은 짜임
  const [mode, setMode] = useState<"home" | "manual" | "sources">("home");
  // 소스 찾기: 원본 릴스(대본 참고용) · 검색어 · 넣은 소스 · 고른 순서
  const [ref, setRef] = useState<{ caption: string } | null>(null);
  const [terms, setTerms] = useState<SearchTerms | null>(null);
  const [sources, setSources] = useState<Src[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [opt, setOpt] = useState<Options>(DEFAULT_OPT);
  const prog = useProgress(VIDEO_PROGRESS);
  const [showProg, setShowProg] = useState(false);
  const [failAt, setFailAt] = useState<StepKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(OPT_KEY) || "null");
      if (s) setOpt({ ...DEFAULT_OPT, ...s });
    } catch {}
  }, []);
  const setO = (p: Partial<Options>) =>
    setOpt((o) => {
      const n = { ...o, ...p };
      try {
        localStorage.setItem(OPT_KEY, JSON.stringify(n));
      } catch {}
      return n;
    });

  useEffect(() => {
    if (running || made) document.body.setAttribute(DIRTY_ATTR, "");
    else document.body.removeAttribute(DIRTY_ATTR);
    return () => document.body.removeAttribute(DIRTY_ATTR);
  }, [running, made]);

  // 인기 영상에서 '이 영상으로 만들기'를 누르고 왔으면 바로 시작
  useEffect(() => {
    const code = params.get("reel");
    if (code && !started.current && /^[A-Za-z0-9_-]{5,40}$/.test(code)) {
      started.current = true;
      const u = `https://www.instagram.com/reel/${code}/`;
      setUrl(u);
      // 인기 게시물의 '각색하기' → 같은 제품 소스 찾기부터
      lastRun.current = "find";
      void findSources(u);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  /** 링크 → 우리 주소로 받은 영상(blob 주소) + 캡션. 받은 만큼 실제 % */
  const download = async (target: string, onFrac: (f: number) => void) => {
    const r = await postJson<{ proxyUrl: string; caption: string }>("/api/video/source", { url: target });
    onFrac(0.15);
    const res = await fetch(r.proxyUrl);
    if (!res.ok || !res.body) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "영상을 받지 못했어요.");
    }
    const total = Number(res.headers.get("content-length") || 0);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (total) onFrac(0.15 + 0.85 * Math.min(1, got / total));
    }
    return { src: URL.createObjectURL(new Blob(parts as BlobPart[], { type: res.headers.get("content-type") || "video/mp4" })), caption: r.caption || "" };
  };

  /**
   * 각색하기 — 세 가지:
   *  · 바로: 원본 릴스(또는 올린 파일)를 그대로 바탕으로
   *  · 소스: 소스 찾기에서 고른 영상들을 이어 붙여 바탕으로 (대본은 원본 캡션 + 소스 장면을 보고)
   *  · 다시: 고친 대본으로 목소리·굽기만
   */
  const make = async (link = url, again?: { src: string; plan: VideoPlan; boxes: Box[]; duration: number }, fromSources?: Src[]) => {
    setError(null);
    setFailAt(null);
    setRunning(true);
    setShowProg(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const voice = opt.narration ? "wait" : "skip";
    prog.begin(
      again
        ? { fetch: "done", join: "skip", analyze: "done", terms: "skip", script: "done", voice: opt.narration ? "run" : "skip", render: opt.narration ? "wait" : "run", finish: "wait" }
        : fromSources
          ? { fetch: "skip", join: fromSources.length > 1 ? "run" : "skip", analyze: fromSources.length > 1 ? "wait" : "run", terms: "skip", script: "wait", voice, render: "wait", finish: "wait" }
          : { fetch: "run", join: "skip", analyze: "wait", terms: "skip", script: "wait", voice, render: "wait", finish: "wait" },
    );
    let at: StepKey = again ? (opt.narration ? "voice" : "render") : fromSources ? (fromSources.length > 1 ? "join" : "analyze") : "fetch";
    const go = (k: StepKey) => {
      at = k;
      prog.set(k, "run");
    };
    try {
      let src: string, plan: VideoPlan, boxes: Box[], duration: number;
      if (again) {
        ({ src, plan, boxes, duration } = again);
      } else {
        if (made) URL.revokeObjectURL(made.url);
        setMade(null);
        let caption = "";
        if (fromSources) {
          if (fromSources.length > 1) {
            src = await concatVideos(fromSources.map((x) => x.src), 90, (f) => prog.tick("join", f));
            prog.set("join", "done");
          } else src = fromSources[0].src;
          caption = ref?.caption ?? "";
        } else if (mode === "manual" && file) {
          src = URL.createObjectURL(file);
          prog.set("fetch", "done");
        } else {
          ({ src, caption } = await download(link, (f) => prog.tick("fetch", f)));
          prog.set("fetch", "done");
        }

        go("analyze");
        const v = await loadVideo(src);
        duration = v.duration;
        if (duration > 90) throw new Error("90초가 넘는 영상은 못 만들어요.");
        const a = await analyzeVideo(v, (f) => prog.tick("analyze", f));
        boxes = a.boxes;
        prog.set("analyze", "done");

        go("script");
        plan = await postJson<VideoPlan>("/api/video/plan", {
          frames: a.frames.map((f) => ({ t: f.t, dataUrl: f.small })),
          caption,
          keyword: opt.keyword.trim(),
          duration,
          slots: boxes.filter((b) => b.kind === "subtitle").map((b) => ({ start: b.start, end: b.end, y: b.y + b.h / 2 })),
        });
        prog.set("script", "done");
      }

      let narration: { lines: Line[]; clips: AudioBuffer[] } | null = null;
      let lines = plan.lines;
      if (opt.narration) {
        go("voice");
        const { audio } = await postJson<{ audio: string[] }>("/api/video/tts", { lines: lines.map((l) => l.text), voice: opt.voice });
        prog.tick("voice", 0.8);
        const clips = audio.every(Boolean) ? await decodeClips(audio) : [];
        if (clips.length) {
          lines = fitLines(lines, clips, duration, CTA_SECONDS);
          narration = { lines, clips };
        }
        prog.set("voice", "done");
      }

      go("render");
      const overlay: Overlay = { hook: plan.hook, subtitles: lines, cta: plan.cta, ad: opt.ad, boxes };
      const { blob, ext } = await renderVideo(src, overlay, narration, (f) => prog.tick("render", f));
      prog.set("render", "done");

      go("finish");
      const out = URL.createObjectURL(blob);
      prog.set("finish", "done");
      setMade({ src, plan: { ...plan, lines }, boxes, duration, url: out, ext });
      setShowProg(false);
    } catch (e) {
      prog.set(at, "fail");
      setFailAt(at);
      const msg = (e as Error).message;
      setError(msg);
    } finally {
      setRunning(false);
    }
  };

  /** 소스 찾기 ▶ — 원본 릴스를 받아 장면을 보고 검색어(한국어·중국어·영어)를 만든다 */
  const findSources = async (target = url) => {
    setError(null);
    setFailAt(null);
    setRunning(true);
    setShowProg(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    prog.begin({ fetch: "run", join: "skip", analyze: "wait", terms: "wait", script: "skip", voice: "skip", render: "skip", finish: "skip" });
    let at: StepKey = "fetch";
    try {
      const { src, caption } = await download(target, (f) => prog.tick("fetch", f));
      prog.set("fetch", "done");
      at = "analyze";
      prog.set("analyze", "run");
      const v = await loadVideo(src);
      const a = await analyzeVideo(v, (f) => prog.tick("analyze", f));
      prog.set("analyze", "done");
      at = "terms";
      prog.set("terms", "run");
      const step = Math.max(1, Math.floor(a.frames.length / 8));
      const t = await postJson<SearchTerms>("/api/video/terms", { frames: a.frames.filter((_, i) => i % step === 0).slice(0, 8).map((f) => ({ t: f.t, dataUrl: f.small })), caption });
      prog.set("terms", "done");
      URL.revokeObjectURL(src);
      setRef({ caption });
      setTerms(t);
      setMode("sources");
      setShowProg(false);
    } catch (e) {
      prog.set(at, "fail");
      setFailAt(at);
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  /** 소스 넣기 — 파일(여러 개) */
  const addFiles = async (files: FileList | File[] | null) => {
    const list = [...(files ?? [])].filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
    if (!list.length) return setError("영상 파일을 골라 주세요.");
    setError(null);
    for (const f of list) {
      setAdding(f.name);
      const src = URL.createObjectURL(f);
      try {
        const { thumb, duration } = await sourceThumb(src);
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        setSources((s) => [...s, { id, src, name: f.name, thumb, duration }]);
        setPicked((p) => [...p, id]);
      } catch {
        URL.revokeObjectURL(src);
        setError(`'${f.name}' 은(는) 열 수 없는 영상이에요.`);
      }
    }
    setAdding(null);
  };
  /** 소스 넣기 — 링크 (공개로 받아지는 것만, 막히면 저장해서 올려 달라고 안내) */
  const addLink = async () => {
    const u = link.trim();
    if (!u) return;
    setError(null);
    setAdding("링크");
    try {
      const { src } = await download(u, () => {});
      const { thumb, duration } = await sourceThumb(src);
      const id = `${Date.now()}`;
      setSources((s) => [...s, { id, src, name: u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40), thumb, duration }]);
      setPicked((p) => [...p, id]);
      setLink("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(null);
    }
  };
  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const removeSource = (id: string) => {
    setSources((s) => s.filter((x) => (x.id === id ? (URL.revokeObjectURL(x.src), false) : true)));
    setPicked((p) => p.filter((x) => x !== id));
  };

  /** 사진 만들기와 같은 안내 — 로그인·코드·키가 없으면 누르기 전에 미리 알려 준다 */
  const [gate, setGate] = useState<"login" | "code" | "blocked" | "key" | null>(null);
  useEffect(() => {
    fetch("/api/me/key")
      .then(async (res) => {
        const d = await res.json().catch(() => ({}));
        if (d.auth === false) return setGate(null);
        if (res.status === 401 || !d.loggedIn) return setGate("login");
        if (d.member === "blocked") return setGate("blocked");
        if (d.member === "none") return setGate("code");
        setGate(d.hasKey ? null : "key");
      })
      .catch(() => {});
  }, []);
  const gateNotice = gate && (
    <div className="notice notice-info gate">
      {gate === "login" ? (
        <>
          <p style={{ margin: "0 0 12px" }}><b>로그인하면 바로 만들 수 있어요.</b> 구글 계정으로 10초면 돼요.</p>
          <Link className="btn btn-primary" href="/login?next=/video">로그인 · 회원가입</Link>
        </>
      ) : gate === "code" ? (
        <>
          <p style={{ margin: "0 0 12px" }}><b>받은 시크릿 코드를 넣으면 바로 쓸 수 있어요.</b> 마이페이지에서 한 번만 넣으면 돼요.</p>
          <Link className="btn btn-primary" href="/mypage">마이페이지에서 코드 넣기</Link>
        </>
      ) : gate === "blocked" ? (
        <p style={{ margin: 0 }}><b>이용이 중지된 계정이에요.</b> 운영자에게 문의해 주세요.</p>
      ) : (
        <>
          <p style={{ margin: "0 0 12px" }}><b>내 OpenAI API 키를 넣으면 바로 만들 수 있어요.</b> API 연결에서 한 번만 넣으면 돼요.</p>
          <Link className="btn btn-primary" href="/connect">API 연결에서 키 넣기</Link>
        </>
      )}
    </div>
  );
  // 멈춘 뒤 '다시' 를 누르면 마지막에 하던 일을 다시
  const lastRun = useRef<"make" | "find" | "sources">("make");
  const blockedByGate = () => {
    if (!gate) return false;
    setError(
      gate === "login" ? "먼저 로그인해 주세요." : gate === "code" ? "먼저 마이페이지에서 시크릿 코드를 넣어 주세요." : gate === "blocked" ? "이용이 중지된 계정이에요." : "먼저 API 연결에서 OpenAI API 키를 넣어 주세요.",
    );
    window.scrollTo(0, 0);
    return true;
  };
  const startFind = () => {
    if (blockedByGate()) return;
    if (!url.trim()) return setError("릴스 주소를 붙여 넣어 주세요.");
    lastRun.current = "find";
    void findSources(url);
  };
  const startSources = () => {
    if (blockedByGate()) return;
    const list = picked.map((id) => sources.find((x) => x.id === id)).filter((x): x is Src => !!x);
    if (!list.length) return setError("각색할 소스를 하나 이상 골라 주세요.");
    lastRun.current = "sources";
    void make(url, undefined, list);
  };
  const retry = () => (lastRun.current === "find" ? startFind() : lastRun.current === "sources" ? startSources() : start());
  const start = (link = url) => {
    lastRun.current = "make";
    if (gate) {
      setError(
        gate === "login" ? "먼저 로그인해 주세요." : gate === "code" ? "먼저 마이페이지에서 시크릿 코드를 넣어 주세요." : gate === "blocked" ? "이용이 중지된 계정이에요." : "먼저 API 연결에서 OpenAI API 키를 넣어 주세요.",
      );
      window.scrollTo(0, 0);
      return;
    }
    if (mode === "home" && !link.trim()) return setError("릴스 주소를 붙여 넣어 주세요.");
    if (mode === "manual" && !file) return setError("영상을 먼저 골라 주세요.");
    void make(link);
  };
  const restart = () => {
    if (made) URL.revokeObjectURL(made.url);
    setMade(null);
    setShowProg(false);
    setError(null);
    setUrl("");
    setFile(null);
    setMode("home");
    sources.forEach((x) => URL.revokeObjectURL(x.src));
    setSources([]);
    setPicked([]);
    setTerms(null);
    setRef(null);
  };

  const save = () => {
    if (!made) return;
    const a = document.createElement("a");
    a.href = made.url;
    a.download = `donjakga_${new Date().toISOString().slice(0, 10)}.${made.ext}`;
    a.click();
  };

  const canStart = !running && (mode === "manual" ? !!file : !!url.trim());
  const needKey = error && /API 연결|마이페이지/.test(error);

  const options = (
    <details className="vd-more">
      <summary>설정 (한 번 정하면 계속 그대로)</summary>
      <div className="vd-opts">
        <label>
          <span>댓글 키워드 (선택)</span>
          <input value={opt.keyword} maxLength={20} placeholder="예: 정보" onChange={(e) => setO({ keyword: e.target.value })} />
        </label>
        <label>
          <span>AI 목소리</span>
          <select value={opt.voice} onChange={(e) => setO({ voice: e.target.value })} disabled={!opt.narration}>
            {VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={opt.narration} onChange={(e) => setO({ narration: e.target.checked })} /> AI 목소리 넣기 (끄면 원본 소리 + 새 자막만)
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={opt.ad} onChange={(e) => setO({ ad: e.target.checked })} /> 영상에 [광고] 표시
        </label>
      </div>
    </details>
  );
  const loading = showProg && !made;

  return (
    <>
      {/* 만드는 중 — 사진 만들기와 같은 화면 (단계·실제 %·지금 하는 일) */}
      {loading && (
        <ProgressPanel
          {...prog}
          failure={
            failAt && (
              <>
                <b>{VIDEO_PROGRESS.meta[failAt].label} 단계에서 멈췄어요.</b>
                <div>이유: {error}</div>
                <div>고치는 법: {FIX[failAt]}</div>
                <div className="row">
                  <button className="btn btn-primary btn-sm" onClick={retry} disabled={running}>{lastRun.current === "find" ? "다시 소스 찾기 ▶" : "다시 각색하기 ▶"}</button>
                  {needKey && <Link className="btn btn-secondary btn-sm" href="/connect">API 연결로 가기 →</Link>}
                  {failAt === "fetch" && mode === "home" && (
                    <button className="btn btn-secondary btn-sm" onClick={() => { setShowProg(false); setError(null); setMode("manual"); }}>영상 직접 올리기</button>
                  )}
                  <button className="btn btn-secondary btn-sm" onClick={() => { setShowProg(false); setError(null); }}>{mode === "sources" ? "소스 화면으로" : "처음으로"}</button>
                </div>
              </>
            )
          }
        />
      )}

      {!loading && !made && mode === "home" && (
        <>
          <h1>영상 콘텐츠 만들기</h1>
          {gateNotice}
          <p className="lead">주소만 넣으면 같은 제품 소스를 찾아 새 대본·자막·AI 목소리로 다시 만들어 드려요.</p>

          {error && <div className="notice notice-error" role="alert">{error}</div>}

          <div className="card stack">
            <label className="field-label" htmlFor="url">인스타그램 릴스 주소</label>
            <input
              id="url"
              type="url"
              inputMode="url"
              placeholder="여기에 주소 붙여 넣기"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && start()}
              autoComplete="off"
            />
            {options}
            <button className="btn btn-primary btn-huge" onClick={startFind} disabled={running}>
              소스 찾기 ▶
            </button>
            <button className="btn btn-secondary btn-block" onClick={() => start()} disabled={running}>
              원본 영상 그대로 각색하기
            </button>
            <p className="muted small" style={{ margin: 0 }}>
              <b>소스 찾기</b>: 같은 제품 영상을 틱톡·샤오홍슈·도우인에서 찾아 새 영상으로 만들어요. 주소 얻는 법: 인스타그램 릴스 오른쪽 아래 ⋯ (또는 종이비행기) → <b>링크 복사</b>
            </p>
          </div>

          <div style={{ textAlign: "center" }}>
            <button className="link-btn" onClick={() => { setError(null); setMode("manual"); }}>
              주소로 안 되나요? 영상을 직접 올려서 만들기
            </button>
          </div>
        </>
      )}

      {!loading && !made && mode === "sources" && (
        <>
          <h1>소스 찾기</h1>
          {gateNotice}
          <p className="lead">같은 제품 영상을 찾아 넣고, 쓸 영상을 골라 각색하세요. 여러 개 고르면 고른 순서대로 이어 붙여요.</p>

          {error && <div className="notice notice-error" role="alert">{error}</div>}

          <section className="card stack">
            <h2 style={{ margin: 0 }}>① 검색어로 찾기</h2>
            <label className="field-label" htmlFor="product">제품</label>
            <input id="product" type="text" value={terms?.product ?? ""} onChange={(e) => setTerms((t) => ({ ...(t ?? { ko: [], zh: [], en: [] }), product: e.target.value }))} placeholder="예: 접이식 수납박스" />
            {(["zh", "en", "ko"] as const).map((lang) => (
              <div key={lang} className="vs-terms">
                <span className="vs-lang">{lang === "zh" ? "중국어" : lang === "en" ? "영어" : "한국어"}</span>
                {(terms?.[lang] ?? []).map((q, i) => (
                  <div key={i} className="vs-term">
                    <input
                      type="text"
                      value={q}
                      aria-label="검색어"
                      onChange={(e) => setTerms((t) => t && { ...t, [lang]: t[lang].map((x, j) => (j === i ? e.target.value : x)) })}
                    />
                    <div className="vs-go">
                      {SEARCH.filter((x) => x.langs.includes(lang)).map((x) => (
                        <a key={x.key} className="btn btn-secondary btn-sm" href={x.url(q)} target="_blank" rel="noopener noreferrer">
                          {x.label}에서 찾기 ↗
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" className="link-btn" onClick={() => setTerms((t) => ({ ...(t ?? { product: "", ko: [], zh: [], en: [] }), [lang]: [...(t?.[lang] ?? []), ""] }))}>
                  + 검색어 더하기
                </button>
              </div>
            ))}
            <div className="notice notice-info" style={{ margin: 0 }}>
              <b>새 탭에서 열려요.</b> 로그인·로봇 확인은 직접 해 주세요. 마음에 드는 영상은
              <b> 틱톡</b>: 공유 → 동영상 저장 · <b>샤오홍슈</b>: ⋯ → 동영상 저장(保存视频) · <b>도우인</b>: 공유 → 저장(保存本地) 으로 휴대폰·PC에 저장한 뒤 아래에 올려 주세요.
            </div>
          </section>

          <section
            className="card stack"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void addFiles(e.dataTransfer.files);
            }}
          >
            <h2 style={{ margin: 0 }}>② 소스 넣기</h2>
            <label className="btn btn-primary btn-block">
              🎬 영상 고르기 (여러 개 한 번에)
              <input type="file" accept="video/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            <p className="muted small" style={{ margin: 0 }}>PC는 영상 파일을 이 칸에 끌어다 놓아도 돼요. 휴대폰은 갤러리에서 고르면 돼요.</p>
            <div className="vs-link">
              <input type="url" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addLink()} placeholder="또는 틱톡·샤오홍슈·도우인 영상 링크 붙여 넣기" inputMode="url" />
              <button className="btn btn-secondary" onClick={addLink} disabled={!!adding || !link.trim()}>링크로 넣기</button>
            </div>
            {adding && <p className="muted small" style={{ margin: 0 }}>넣는 중… {adding}</p>}

            {sources.length > 0 && (
              <div className="vs-grid">
                {sources.map((x) => {
                  const n = picked.indexOf(x.id);
                  return (
                    <div key={x.id} className={`vs-card${n >= 0 ? " on" : ""}`}>
                      <button type="button" className="vs-pick" onClick={() => togglePick(x.id)} aria-pressed={n >= 0} title={n >= 0 ? "빼기" : "고르기"}>
                        <img src={x.thumb} alt={x.name} />
                        <span className="vs-num">{n >= 0 ? n + 1 : ""}</span>
                        <span className="vs-len">{Math.round(x.duration)}초</span>
                      </button>
                      <div className="vs-meta">
                        <small title={x.name}>{x.name}</small>
                        <button type="button" className="link-btn" onClick={() => removeSource(x.id)}>지우기</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {sources.length > 0 && <p className="muted small" style={{ margin: 0 }}>누르면 고르기/빼기. 숫자 순서대로 이어 붙여요 (최대 90초).</p>}
          </section>

          <section className="card stack">
            <h2 style={{ margin: 0 }}>③ 설정 (선택)</h2>
            {options}
          </section>

          <button className="btn btn-primary btn-huge" onClick={startSources} disabled={running || !picked.length}>
            각색하기 ▶ {picked.length > 0 && `(${picked.length}개)`}
          </button>
          <div style={{ textAlign: "center", marginTop: 12 }}>
            <button className="link-btn" onClick={restart}>← 주소 넣는 화면으로</button>
          </div>
        </>
      )}

      {!loading && !made && mode === "manual" && (
        <>
          <h1>직접 올려서 만들기</h1>
          {gateNotice}
          <p className="lead">영상 파일을 올려 주세요. 장면과 원본 글자는 AI가 읽어요.</p>

          {error && <div className="notice notice-error" role="alert">{error}</div>}

          <section className="card stack">
            <h2 style={{ margin: 0 }}>① 영상 (90초 이하)</h2>
            <label className="btn btn-primary btn-block">
              🎬 영상 고르기
              <input type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            </label>
            {file && (
              <>
                <div className="key-status ok"><span>✓ 고른 영상</span><b>{file.name}</b></div>
                <button className="btn btn-secondary" onClick={() => setFile(null)}>영상 지우기</button>
              </>
            )}
          </section>

          <section className="card stack">
            <h2 style={{ margin: 0 }}>② 설정 (선택)</h2>
            {options}
          </section>

          <button className="btn btn-primary btn-huge" onClick={() => start()} disabled={running}>
            각색하기 ▶
          </button>
          <div style={{ textAlign: "center", marginTop: 12 }}>
            <button className="link-btn" onClick={restart}>← 주소 넣는 화면으로</button>
          </div>
        </>
      )}

      {made && !loading && (
        <div className="vd">
          <h1>각색이 끝났어요!</h1>
          <p className="lead">
            완성본을 확인하고 자막·대본만 고치면 돼요. 다 됐으면 아래 초록 버튼을 누르세요.
          </p>
          {error && <div className="notice notice-error" role="alert">{error}</div>}

          <section className="card vd-result">
            <div className="vd-result-grid">
              <video className="vd-player" src={made.url} controls playsInline />
              <div className="vd-side">
                <div className="sf-caption-head">
                  <b>캡션</b>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(made.plan.caption);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                  >
                    {copied ? "복사됨" : "복사"}
                  </button>
                </div>
                <textarea className="vd-caption" rows={7} value={made.plan.caption} onChange={(e) => setMade({ ...made, plan: { ...made.plan, caption: e.target.value } })} />
                <details className="vd-more">
                  <summary>자막·대본 고치기</summary>
                  <ScriptEditor plan={made.plan} onChange={(plan) => setMade({ ...made, plan })} />
                  <button
                    className="btn btn-primary btn-block"
                    disabled={running}
                    onClick={() => make(url, { src: made.src, plan: made.plan, boxes: made.boxes, duration: made.duration })}
                  >
                    고친 대로 다시 만들기
                  </button>
                </details>
              </div>
            </div>
          </section>

          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={() => start()} disabled={running}>🔄 다시 각색하기</button>
            <button className="btn btn-secondary" onClick={restart} disabled={running}>처음으로</button>
          </div>

          <div className="approve-bar">
            <div className="inner">
              <button className="btn btn-ok btn-huge" onClick={save}>
                ✅ 승인하고 내려받기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ScriptEditor({ plan, onChange }: { plan: VideoPlan; onChange: (p: VideoPlan) => void }) {
  const setLine = (i: number, text: string) => onChange({ ...plan, lines: plan.lines.map((l, j) => (j === i ? { ...l, text } : l)) });
  return (
    <div className="vd-editor">
      <label className="sf-field">
        <span>상단 제목</span>
        {[0, 1].map((i) => (
          <input
            key={i}
            value={plan.hook[i] ?? ""}
            onChange={(e) => {
              const hook = [plan.hook[0] ?? "", plan.hook[1] ?? ""];
              hook[i] = e.target.value;
              onChange({ ...plan, hook: hook[1] ? hook : [hook[0]] });
            }}
          />
        ))}
      </label>
      <div className="sf-field">
        <span>내레이션 · 자막 (AI 목소리가 이대로 읽어요)</span>
        {plan.lines.map((l, i) => (
          <div key={i} className="vd-line">
            <em>{l.start.toFixed(1)}초</em>
            <input value={l.text} onChange={(e) => setLine(i, e.target.value)} />
          </div>
        ))}
      </div>
    </div>
  );
}
