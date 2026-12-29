"use client";

import { VIDEO_EVENT } from "@/lib/video-sync";
import { speakOwn } from "@/lib/video/own-voice";
import Link from "next/link";
import StudioHero from "@/components/studio/StudioHero";
import { DESIGN } from "@/lib/design";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DIRTY_ATTR } from "@/components/SiteNav";
import { analyzeVideo, loadVideo, postJson, textCoverage, type Box, type Overlay } from "@/lib/shortform/client";
import { STALL_SEC, checkSilence, decodeClips, grabFrames, renderEdited, renderVideo } from "@/lib/video/render";
import { concatVideos, sourceThumb } from "@/lib/video/concat";
import { MESS_MAX, MESS_OK, canClean, cleanVideo, sourceMess, type OverlayFinder } from "@/lib/video/clean";
import { breakKorean } from "@/lib/video/kbreak";
import { fitLines, lineCuts, reviewCuts, type Fitted } from "@/lib/video/fit";
import { FOOTAGE_ENOUGH, FOOTAGE_MIN, SAME_MIN, footageSpeed, rangeSec, shotTimes, type Range } from "@/lib/video/usable";
import { usableRanges } from "@/lib/video/usable-scan";
import { flashCuts, planCuts, repeatedCuts, type Cut } from "@/lib/video/shots";
import { sceneBreaks } from "@/lib/video/scenes";
import { dmFor, pinnedFor } from "@/lib/video/post";
import { BREATH, DEFAULT_SPEED, DEFAULT_VSPEED, VSPEEDS, ctaPlayedFull, forSpeech, layout, louder, trimBreaths } from "@/lib/video/voice";
import { groupLines, lineStarts } from "@/lib/video/sentence";
import { DEFAULT_VOICE, OPT_KEY, OPT_KEY_OLD, SPEED_V, editStyle, freshSpeed, loadRefRhythm, rhythmMaxChars, rhythmPrompt, validVoice, type EditStyleId } from "@/lib/video/prefs";
import { CoverMaker, RefPick, StylePick, VoicePick } from "@/components/video/VideoExtras";
import PersonaFace, { AUTO_FACE, personaFace } from "./PersonaFace";
import { allPersonas, lengthRange, loadPicked, pickedOne, savePicked, type Persona } from "@/lib/video/persona";
import { HELPER_NAME, helperFetch, helperScore, helperSearch, helperShow, helperStatus } from "@/lib/video/helper";
import { cutSound, isQuiet, originalSound } from "@/lib/video/original-sound";
import { quietTimes } from "@/lib/video/quiet";
import { CTA_SECONDS, mixFound, rankFound, readableLines, type FoundVideo, type Line, type SearchTerms, type VideoPlan, OWN_VOICES, voiceBase, voiceLabel } from "@/lib/video/shared";
import {
  AD_OFF_NOTICE,
  AD_TEXTS,
  allVideoTemplates,
  lineMaxW,
  loadActiveVideoTemplate,
  loadAd,
  loadWatermark,
  measurerFor,
  prefillWatermark,
  saveActiveVideoTemplate,
  saveAd,
  saveWatermark,
  type AdStyle,
  type VideoTemplate,
} from "@/lib/video/style";
import { fits, maxCharsFor, splitTimed } from "@/lib/video/oneline";
import { loadFonts } from "@/lib/webfonts";
import ProgressPanel, { useProgress, type ProgressConfig } from "@/components/ProgressPanel";
/** 원본에 붙인 화살표·이모지·로고 자리 찾기 (서버 AI, 이용자 본인 키) — 실패하면 글자만 지운다 */
const findOverlays: OverlayFinder = async (frames) => (await postJson<{ frames: Awaited<ReturnType<OverlayFinder>> }>("/api/video/overlays", { frames })).frames;

type StepKey = "fetch" | "look" | "terms" | "search" | "download" | "clean" | "join" | "analyze" | "script" | "voice" | "render" | "finish";
/** 영상 각색 단계 — 사진 만들기와 같은 '만드는 중' 화면. weight=전체 %에서 몫, expect=보통 걸리는 초(서버 기다리는 단계만 씀) */
const VIDEO_PROGRESS: ProgressConfig<StepKey> = {
  order: ["fetch", "look", "terms", "search", "download", "clean", "join", "analyze", "script", "voice", "render", "finish"],
  meta: {
    fetch: { label: "영상 가져오기", doing: "인스타그램에서 원본 영상을 내려받는 중", title: "영상을 가져오고 있어요", weight: 12, expect: 0 },
    look: { label: "원본 살펴보기", doing: "원본 장면을 보고 어떤 제품인지 살피는 중", title: "원본을 살펴보고 있어요", weight: 6, expect: 0 },
    terms: { label: "검색어 만들기", doing: "제품을 알아보고 한국어·중국어·영어 검색어를 만드는 중", title: "검색어를 만들고 있어요", weight: 6, expect: 10 },
    search: { label: "소스 찾기", doing: "같은 제품을 찍은 영상을 틱톡에서 찾는 중 (도우미가 켜져 있으면 샤오홍슈·도우인까지)", title: "같은 제품 영상을 찾고 있어요", weight: 10, expect: 4 },
    download: { label: "소스 받기", doing: "잘 나온 영상을 골라 내려받는 중", title: "소스 영상을 받고 있어요", weight: 12, expect: 0 },
    clean: { label: "원본 글자 지우기", doing: "소스 영상에 박힌 글자·자막·워터마크를 AI 로 지우는 중", title: "원본 글자·워터마크를 지우고 있어요", weight: 40, expect: 0 },
    join: { label: "소스 이어 붙이기", doing: "고른 소스 영상을 순서대로 이어 붙이는 중 (영상 길이만큼 걸려요)", title: "소스를 이어 붙이고 있어요", weight: 20, expect: 0 },
    analyze: { label: "영상 분석", doing: "장면을 살펴보고 원본 글자 자리를 찾는 중", title: "영상을 분석하고 있어요", weight: 12, expect: 0 },
    script: { label: "새 대본 쓰기", doing: "장면에 맞춰 새 대본·자막을 쓰는 중", title: "새 대본을 쓰고 있어요", weight: 20, expect: 15 },
    voice: { label: "목소리 만들기", doing: "대본을 AI 목소리로 읽히는 중", title: "AI 목소리를 만들고 있어요", weight: 16, expect: 12 },
    render: { label: "자막 입히기", doing: "자막·목소리를 영상에 입혀 굽는 중 (영상 길이만큼 걸려요)", title: "완성 영상을 굽고 있어요", weight: 36, expect: 0 },
    finish: { label: "마무리", doing: "저장할 파일을 준비하는 중", title: "거의 다 됐어요", weight: 4, expect: 1 },
  },
};
/** 멈춘 단계별 '어떻게 고치나' */
const FIX: Record<StepKey, string> = {
  fetch: "링크가 맞는지, 공개 계정의 영상인지 확인해 주세요. 계속 안 되면 '영상 파일 직접 올리기'로 올려 주세요.",
  analyze: "영상 파일이 깨졌거나 너무 길 수 있어요. 90초 이하의 다른 영상으로 다시 해 주세요.",
  clean: "만드는 동안 이 탭을 켜 두세요. 계속 안 되면 설정에서 '원본 글자·워터마크 자동으로 지우기'를 끄고 다시 해 보세요.",
  join: "만드는 동안 이 탭을 켜 두세요. 계속 안 되면 소스를 하나만 골라 보세요.",
  look: "영상 파일이 깨졌을 수 있어요. 다른 영상으로 다시 해 주세요.",
  search: "같은 제품 영상을 못 찾았어요. '소스 직접 고르기'에서 검색어를 바꾸거나 영상을 직접 올려 주세요.",
  download: "잠시 뒤 다시 눌러 주세요. 계속 안 되면 '소스 직접 고르기'에서 영상을 직접 올려 주세요.",
  terms: "API 연결에서 OpenAI 키가 연결돼 있는지 확인해 주세요. 검색어는 아래 칸에 직접 써도 돼요.",
  script: "API 연결에서 OpenAI 키가 연결돼 있는지, OpenAI 잔액이 남아 있는지 확인해 주세요.",
  voice: "1~2분 뒤 다시 눌러 보고, 계속 안 되면 설정에서 'AI 목소리 넣기'를 끄고 만들어 보세요.",
  render: "만드는 동안 컴퓨터가 잠들지 않게 하고 다시 눌러 주세요.",
  finish: "다시 한 번 눌러 주세요.",
};
/** 플랫폼 검색 — 새 탭으로 연다 (검색·로그인·로봇 확인은 사용자 브라우저에서) */
const SEARCH: { key: string; label: string; langs: ("ko" | "zh" | "en")[]; url: (q: string) => string }[] = [
  { key: "tiktok", label: "틱톡", langs: ["en", "zh", "ko"], url: (q) => `https://www.tiktok.com/search/video?q=${encodeURIComponent(q)}` },
  { key: "xhs", label: "샤오홍슈", langs: ["zh"], url: (q) => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(q)}&type=51` },
  { key: "douyin", label: "도우인", langs: ["zh"], url: (q) => `https://www.douyin.com/search/${encodeURIComponent(q)}?type=video` },
];
type Options = { keyword: string; voice: string; narration: boolean; ad: boolean; autoPick: boolean; clean: boolean; speed: number; style: EditStyleId; vspeed: number; speedV?: number; cn?: boolean; /** 말 없는 원본이면 AI 목소리 대신 원본 소리 + 자막만 */ keepSound?: boolean };
const DEFAULT_OPT: Options = { keyword: "나도", voice: DEFAULT_VOICE, narration: true, ad: true, autoPick: true, clean: true, speed: DEFAULT_SPEED, style: "basic", vspeed: DEFAULT_VSPEED, speedV: SPEED_V, cn: false, keepSound: true };
/** 자동으로 고르는 소스 수 */
const AUTO_PICK = 4; // 소스 3~4개면 영상 하나 충분 (캡컷 자동컷 경험)
/** 쓸 수 있는 컷이 짧은 소스가 많을 때는 이만큼까지 */
const MAX_PICK = 6;
/** 박힌 글자가 이보다 많으면(화면 넓이×시간 비율) '글자 많은 영상'으로 보고 뒤로 보낸다 */

/** 소스 찾기에서 넣은 영상 하나 */
type Src = { id: string; src: string; name: string; thumb: string; duration: number; text?: number; mess?: number; size?: string; /** 쓸 수 있는 컷 구간 (같은 제품·깨끗한 화면만) */ use?: Range[] };

/**
 * 페르소나별 대본 중 장면과 가장 잘 맞는 순 (타임투 방식) — 같은 장면 반복 없이 컷을 미리 짜 보고,
 * 원하는 장면에서 1초 넘게 밀려난 줄(맞는 컷이 없는 줄)이 적고 길이가 페르소나 범위 안인 것이 먼저.
 * 밀려난 줄은 그 자리 장면으로 고쳐 둔다 (맞지 않는 줄 조정).
 */
function rankPlans(plans: VideoPlan[], srcDur: number, personas: Persona[]): VideoPlan[] {
  const scored = plans.map((p) => {
    const durs = p.lines.map((l) => Math.max(0.6, l.text.replace(/\s/g, "").length / 7));
    const starts = durs.reduce<number[]>((a, d, i) => [...a, i ? a[i - 1] + durs[i - 1] : 0], []);
    const wants = p.lines.map((l) => l.scene ?? l.start);
    const cuts = planCuts(wants, durs, starts, srcDur);
    const miss = cuts.filter((c, i) => Math.abs(c.from - Math.min(wants[i], Math.max(0, srcDur - durs[i]))) > 1).length;
    const per = personas.find((x) => x.id === p.persona?.id);
    const r = lengthRange(per?.length ?? "150~260자");
    const len = p.lines.reduce((a, l) => a + l.text.replace(/\s/g, "").length, 0);
    const off = len < r.min ? (r.min - len) / 20 : len > r.max ? (len - r.max) / 20 : 0;
    const fixed = { ...p, lines: p.lines.map((l, i) => ({ ...l, scene: cuts[i].from })) };
    return { p: fixed, s: miss + off };
  });
  return scored.sort((a, b) => a.s - b.s).map((x) => x.p);
}

/** 고쳐 쓰고 복사하는 글 칸 (캡션·고정 댓글·자동 DM) */
function CopyBox({ title, note, rows, value, onChange }: { title: string; note?: string; rows: number; value: string; onChange: (v: string) => void }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="vd-copy">
      <div className="sf-caption-head">
        <b>{title}</b>
        <button
          className="btn btn-secondary btn-sm"
          aria-label={`${title} 복사`}
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setOk(true);
            setTimeout(() => setOk(false), 1500);
          }}
        >
          {ok ? "복사됨" : "복사"}
        </button>
      </div>
      {note && <p className="muted small">{note}</p>}
      <textarea className="vd-caption" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} aria-label={title} />
    </div>
  );
}

type Made = {
  src: string;
  plan: VideoPlan;
  boxes: Box[];
  duration: number;
  url: string;
  ext: string;
  /** 굽고 나서 자동 검사 — 말 사이 0.15초 넘는 빈 곳, 길이, 댓글 안내가 끝까지 읽혔는지 */
  check?: { gaps: number; length: number; ctaFull: boolean; cuts: number; subs: number; repeats: number; flash?: number; stalled?: boolean } | null;
  /** 굽고 나서 AI 장면 점수 — 평균(1~5), 낮은 장면 수, 바꾼 장면 수 */
  review?: Fitted | null;
  frames?: { t: number; dataUrl: string }[];
  /** 원본 소리 + 자막만으로 만든 영상 */
  quiet?: boolean;
  /** 원본 한 편을 그대로 쓴 것 (소스를 이어 붙인 게 아니라) */
  single: boolean;
  caption: string;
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
  // 자동으로 찾은 틱톡 영상 후보 (소스 화면에서 바꿔 넣을 수 있게)
  const [found, setFound] = useState<FoundVideo[]>([]);
  const [opt, setOpt] = useState<Options>(DEFAULT_OPT);
  const prog = useProgress(VIDEO_PROGRESS);
  const [showProg, setShowProg] = useState(false);
  const [failAt, setFailAt] = useState<StepKey | null>(null);
  /** 원본 소리와, 말 없는 영상인지 들어 본 결과 — 같은 원본으로 다시 만들 때 또 듣지 않는다 */
  const sound = useRef<{ audio: AudioBuffer | null; quiet: boolean }>({ audio: null, quiet: false });
  const [error, setError] = useState<string | null>(null);
  /** 도우미 창에서 사람이 확인·로그인해야 할 때 안내 */
  const [helperNote, setHelperNote] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  /** 페르소나별 대본 (장면과 잘 맞는 순) — 결과 화면 '다른 페르소나로 보기' */
  const [alts, setAlts] = useState<VideoPlan[]>([]);
  const [running, setRunning] = useState(false);
  const started = useRef(false);
  // 디자인 템플릿 + 워터마크 (영상 디자인 템플릿 탭과 같은 저장소)
  const [tpls, setTpls] = useState<VideoTemplate[]>([]);
  const [tplId, setTplId] = useState("");
  const [wmText, setWmText] = useState("");
  const [ad, setAdState] = useState<AdStyle>({ on: true, text: "광고", size: 28, x: "left" });
  const setAd = (p: Partial<AdStyle>) =>
    setAdState((a) => {
      const n = { ...a, ...p };
      saveAd(n);
      return n;
    });
  useEffect(() => {
    const load = () => {
      setAdState(loadAd());
      setTpls(allVideoTemplates());
      setTplId(loadActiveVideoTemplate().id);
      setWmText(loadWatermark().text);
    };
    load();
    prefillWatermark().then((t) => t && setWmText(t));
    // 로그인 계정에서 받아 오면 다시 읽는다
    window.addEventListener(VIDEO_EVENT, load);
    return () => window.removeEventListener(VIDEO_EVENT, load);
  }, []);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(OPT_KEY) || "null");
      // 빠르기 기본이 바뀌면 예전 기본값 그대로 쓰던 사람만 새 기본으로
      if (s && (s.speedV ?? 0) < SPEED_V) {
        s.speed = freshSpeed(s);
        if (!s.speedV) s.vspeed = DEFAULT_VSPEED;
        s.speedV = SPEED_V;
        localStorage.setItem(OPT_KEY, JSON.stringify({ ...DEFAULT_OPT, ...s }));
      }
      if (s) setOpt({ ...DEFAULT_OPT, ...s, voice: validVoice(s.voice) });
      else {
        // 예전 설정(v1)을 이어받되, 비어 있던 댓글 키워드는 새 기본('나도')으로
        const old = JSON.parse(localStorage.getItem(OPT_KEY_OLD) || "null");
        if (old) setOpt({ ...DEFAULT_OPT, ...old, voice: validVoice(old.voice), keyword: old.keyword || DEFAULT_OPT.keyword });
      }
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
      lastRun.current = "auto";
      void autoRun(u);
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
  /** 자막 한 줄 최대 글자 — 템플릿 넓이, 편집 스타일, 예시 영상 리듬 중 가장 짧은 것 */
  const lineChars = () => {
    const st = loadActiveVideoTemplate().sub;
    const fit = maxCharsFor(measurerFor(st), lineMaxW(st));
    return Math.max(8, Math.min(16, fit, editStyle(opt.style).maxChars, rhythmMaxChars(loadRefRhythm(), opt.speed || DEFAULT_SPEED) ?? 16));
  };
  /** 소스 영상 빠르기 */
  const vsp = () => Math.min(1.5, Math.max(1, opt.vspeed || DEFAULT_VSPEED));
  /** 원본 소리를 꺼내 말이 있는지 들어 본다 */
  const hear = async (src: string, caption: string) => {
    const audio = await originalSound(src);
    return { audio, quiet: !!audio && (await isQuiet(audio, caption)) };
  };
  /** 말 없는 영상의 완성 길이 — 원본 한 편이면 그대로, 소스를 이었으면 원본 소리와 소스 화면 중 짧은 쪽 */
  const quietTotal = (duration: number, single: boolean) => (single ? Math.max(1, duration - 0.15) /* 끝에 닿아 첫 장면으로 돌아가지 않게 */ : Math.min(sound.current.audio?.duration ?? duration, duration / footageSpeed(duration, vsp())));
  const make = async (
    link = url,
    again?: { src: string; plan: VideoPlan; boxes: Box[]; duration: number; frames?: { t: number; dataUrl: string }[]; /** 이용자가 고친 자막 시간을 그대로 */ timed?: boolean },
    fromSources?: Src[],
    cont?: { perSec: number; maxSec: number; caption: string; continued?: boolean },
    /** 다 만든 화면(글자 지우기·이어 붙이기 끝)에 소리만 바꿔 대본부터 다시 */
    redo?: Made,
  ) => {
    setError(null);
    setFailAt(null);
    setRunning(true);
    setShowProg(true);
    if (!cont?.continued) window.scrollTo({ top: 0, behavior: "smooth" });
    // 원본 소리 + 자막만으로 만들지. 원본 한 편짜리는 영상을 받은 뒤에 들어 보고 정한다
    if (!again && !fromSources && !redo) sound.current = { audio: null, quiet: false };
    let quiet = opt.narration && sound.current.quiet && !!sound.current.audio;
    const single = again ? !!made?.single : redo ? redo.single : !fromSources;
    const speak = () => opt.narration && !quiet;
    const voice = speak() ? "wait" : "skip";
    // 소스 영상에 박힌 글자·워터마크 지우기 (설정, 기본 켬) — WebGPU 가 되는 브라우저에서만
    const doClean = !!fromSources && !again && opt.clean !== false && (await canClean());
    // 주소 하나·직접 올린 영상('원본 영상 그대로 각색하기')도 원본 글자를 지운다 — 안 지우면 상단 카피가 원본 제목과 겹친다
    const cleanOne = !fromSources && !again && !redo && opt.clean !== false && (await canClean());
    /** 소스마다 쓸 구간 — 자동으로 고른 소스만 있다 */
    const uses = fromSources?.map((x) => x.use);
    const multi = !!fromSources && (fromSources.length > 1 || (!doClean && !!uses?.[0]));
    const first: StepKey = doClean ? "clean" : multi ? "join" : "analyze";
    if (cont?.continued && fromSources) {
      // 자동 소스 찾기에서 이어서 — 앞 단계(가져오기~받기)는 이미 끝났다
      prog.set("clean", doClean ? "run" : "skip");
      prog.set("join", multi ? (first === "join" ? "run" : "wait") : "skip");
      prog.set("analyze", first === "analyze" ? "run" : "wait");
    } else prog.begin(
      again
        ? { fetch: "done", look: "skip", terms: "skip", search: "skip", download: "skip", clean: "skip", join: "skip", analyze: "done", script: "done", voice: speak() ? "run" : "skip", render: speak() ? "wait" : "run", finish: "wait" }
        : redo
          ? { fetch: "skip", look: "skip", terms: "skip", search: "skip", download: "skip", clean: "skip", join: "skip", analyze: "run", script: "wait", voice, render: "wait", finish: "wait" }
        : fromSources
          ? { fetch: "skip", look: "skip", terms: "skip", search: "skip", download: "skip", clean: doClean ? "run" : "skip", join: multi ? (first === "join" ? "run" : "wait") : "skip", analyze: first === "analyze" ? "run" : "wait", script: "wait", voice, render: "wait", finish: "wait" }
          : { fetch: "run", look: "skip", terms: "skip", search: "skip", download: "skip", clean: cleanOne ? "wait" : "skip", join: "skip", analyze: "wait", script: "wait", voice, render: "wait", finish: "wait" },
    );
    if (quiet) prog.set("voice", "skip");
    let at: StepKey = again ? (speak() ? "voice" : "render") : redo ? "analyze" : fromSources ? first : "fetch";
    const go = (k: StepKey) => {
      at = k;
      prog.set(k, "run");
    };
    let caption = again ? (made?.caption ?? "") : "";
    /** 이번에 쓸 소스 화면 빠르기 — 소스가 짧으면 늦춘다 */
    let pace = vsp();
    try {
      let src: string, plan: VideoPlan, boxes: Box[], duration: number;
      /** 장면 후보 사진 (시각 + 작은 사진) — 굽고 나서 장면 점수·바꾸기에 쓴다 */
      let cands: { t: number; dataUrl: string }[] = again?.frames ?? [];
      if (again) {
        ({ src, plan, boxes, duration } = again);
        if (!single) pace = footageSpeed(duration, pace);
      } else {
        if (made) URL.revokeObjectURL(made.url);
        setMade(null);
        if (redo) {
          src = redo.src;
          caption = redo.caption;
        } else if (fromSources) {
          let srcs = fromSources.map((x) => x.src);
          let keep = uses;
          if (doClean) {
            // 소스마다 쓰는 길이만큼만 지운다 (이어 붙일 때 그 앞부분만 쓰니까)
            const per = Math.min(cont?.perSec ?? 90, cont?.maxSec ?? 90) + 0.3;
            const cleaned: string[] = [];
            let sec = 0;
            for (let k = 0; k < srcs.length; k++) {
              const r = await cleanVideo(srcs[k], uses?.[k] ? rangeSec(uses[k]!) + 0.3 : per, (f, note) => prog.tick("clean", (k + f) / srcs.length, `${note}${srcs.length > 1 ? ` (영상 ${k + 1}/${srcs.length})` : ""}`), { findOverlays, keep: uses?.[k] });
              if (!r.frames) continue; // 지울 자리가 너무 넓은 소스는 뺀다
              cleaned.push(r.src);
              sec += r.frames / 30;
              console.info("[clean]", k, `${r.frames}프레임`, `${r.seconds.toFixed(1)}초`);
            }
            if (!cleaned.length || (cont?.continued && sec < FOOTAGE_MIN * 0.8)) throw new Error("큰 글자를 뺀 깨끗한 화면이 너무 짧게 남았어요. 지운 자국이 심한 영상이 될 것 같아 멈췄어요. '소스 직접 고르기'에서 다른 영상을 골라 주세요.");
            srcs = cleaned;
            keep = undefined;
            prog.set("clean", "done");
            if (multi) go("join");
          }
          if (multi) {
            src = await concatVideos(srcs, cont?.maxSec ?? 90, (f) => prog.tick("join", f), cont?.perSec, keep);
            prog.set("join", "done");
          } else src = srcs[0];
          caption = cont?.caption ?? ref?.caption ?? "";
        } else if (mode === "manual" && file) {
          src = URL.createObjectURL(file);
          prog.set("fetch", "done");
        } else {
          ({ src, caption } = await download(link, (f) => prog.tick("fetch", f)));
          prog.set("fetch", "done");
        }
        // 말 없이 소리와 자막만 있는 영상인지 먼저 들어 본다 (글자를 지우는 동안 같이)
        const listening = !redo && !fromSources && opt.narration && opt.keepSound !== false ? hear(src, caption) : null;
        if (cleanOne) {
          go("clean");
          const r = await cleanVideo(src, 90, (f, note) => prog.tick("clean", f, note), { findOverlays });
          src = r.src;
          console.info("[clean]", `${r.frames}프레임`, `${r.seconds.toFixed(1)}초`);
          prog.set("clean", "done");
        }

        go("analyze");
        if (listening) {
          sound.current = await listening;
          quiet = sound.current.quiet;
          if (quiet) prog.set("voice", "skip");
        }
        const v = await loadVideo(src);
        duration = v.duration;
        if (!single) pace = footageSpeed(duration, pace);
        if (duration > 90) throw new Error("90초가 넘는 영상은 못 만들어요.");
        const a = await analyzeVideo(v, (f) => prog.tick("analyze", f));

        // AI 로 이미 지운 영상은 예전 '글자 자리 흐리게 가리기'를 하지 않는다 — 멀쩡한 모서리를 글자로 잘못 보고 얼룩을 만들었다
        boxes = redo ? redo.boxes : doClean || cleanOne ? [] : a.boxes;
        cands = a.frames.map((f) => ({ t: f.t, dataUrl: f.small }));
        // 컷마다 한 장씩 보여 줘야 대본이 실제 장면을 보고 써진다 (고르게 10장만 보내면 안 본 컷이 자막 밑에 깔렸다)
        if (opt.narration && !(quiet && single) && !boxes.length) {
          const times = shotTimes(await sceneBreaks(src), duration);
          if (times.length >= 4) cands = (await grabFrames(src, times, 360)).map((dataUrl, k) => ({ t: times[k], dataUrl }));
        }
        prog.set("analyze", "done");

        go("script");
        if (opt.narration && !(quiet && single)) void sceneBreaks(src); // 대본을 쓰는 동안 장면이 바뀌는 곳을 미리 찾아 둔다
        // 페르소나를 하나 골랐으면 그것만, 'AI가 알아서'면 6가지로 동시에 쓰고 장면과 가장 잘 맞는 것을 고른다 (나머지는 '다른 페르소나로 보기')
        const pickIds = loadPicked();
        const personas = pickIds.map((id) => allPersonas().find((x) => x.id === id)).filter((x): x is Persona => !!x);
        prog.tick("script", 0.1, personas.length === 1 ? `'${personas[0].name}' 페르소나로 대본을 쓰는 중` : `페르소나 ${personas.length}가지로 대본을 써 보고 가장 잘 맞는 걸 고르는 중`);
        const res = await postJson<{ plans: VideoPlan[] }>("/api/video/plan", {
          personas,
          speed: opt.speed,
          vspeed: pace,
          frames: cands,
          caption,
          keyword: opt.keyword.trim(),
          // 자막은 무조건 한 줄 — 고른 템플릿 글자 크기로 한 줄에 들어가는 글자 수를 계산해 AI 에게 알려 준다
          maxChars: lineChars(),
          // 편집 스타일·예시 영상 리듬 → 대본 쓰는 AI 에게
          direction: [editStyle(opt.style).prompt, rhythmPrompt(loadRefRhythm())].filter(Boolean).join("\n"),
          duration,
          quiet: quiet ? { total: quietTotal(duration, single), synced: single } : undefined,
          slots: boxes.filter((b) => b.kind === "subtitle").map((b) => ({ start: b.start, end: b.end, y: b.y + b.h / 2 })),
        });
        // 서버가 컷 맞춤 심사로 정렬해 왔으면 그 순서, 아니면(데모) 여기서 미리 컷을 짜 보고 정렬
        const ranked = res.plans.every((x) => x.quality?.score !== undefined) ? res.plans : rankPlans(res.plans, duration, personas);
        // 캡션 첫 줄 광고 문구 (설정에서 끌 수 있음, 기본 켬)
        plan = ranked[0];
        setAlts(ranked);
        prog.set("script", "done");
      }

      let narration: { lines: Line[]; clips: AudioBuffer[]; at?: number[] } | null = null;
      // 목소리를 끄고 만들면 자막은 읽는 속도에 맞춰 보여 준다
      let lines = opt.narration ? plan.lines : readableLines(plan.lines, duration);
      /** 컷 편집 (목소리를 켰을 때) — 자막 1줄 = 목소리 1조각 = 화면 1컷, 빈 곳 없이 이어 붙임 */
      let edit: { cuts: Cut[]; total: number; ctaAt: number; speed: number } | null = null;
      /** 소스 안에서 장면이 바뀌는 시각들 — 컷이 그 경계에 걸려 다른 장면이 번쩍이지 않게 */
      let breaks: number[] = [];
      /** 목소리·굽기 전에 자막과 화면을 맞춘다. 이용자가 고친 자막은 건드리지 않는다. 심사가 안 되면 그대로 */
      const fit = async (ls: { text: string; scene: number }[], step: StepKey) => {
        if (again || !ls.length || !cands.length) return ls;
        const st = loadActiveVideoTemplate().sub;
        const m = measurerFor(st);
        const w = lineMaxW(st);
        try {
          return await fitLines({ src, lines: ls, cta: plan.cta, dur: duration, breaks: await sceneBreaks(src), cands, speed: opt.speed || DEFAULT_SPEED, vspeed: pace, maxChars: lineChars(), oneLine: (t) => breakKorean(t, m, w, lineChars()).length === 1, tick: (note) => prog.tick(step, 0.02, note) });
        } catch (e) {
          console.warn("[자막 맞춤]", e);
          return ls;
        }
      };
      if (quiet) {
        // 말 없는 영상 — 원본 소리를 깔고 자막만. 원본 한 편이면 화면도 원본 그대로 흘러 소리와 맞는다
        const total = quietTotal(duration, single);
        const ctaAt = Math.max(0.5, total - CTA_SECONDS);
        if (!single) {
          go("script");
          const f = await fit(plan.lines.map((l) => ({ text: l.text, scene: l.scene ?? l.start })), "script");
          plan = { ...plan, lines: plan.lines.map((l, i) => ({ ...l, ...f[i] })) };
          prog.set("script", "done");
        }
        lines = again?.timed ? plan.lines.filter((l) => l.start < ctaAt).map((l) => ({ ...l, end: Math.min(l.end, ctaAt) })) : quietTimes(plan.lines, total, single);
        if (single) edit = { cuts: [{ at: 0, from: 0, dur: total }], total, ctaAt, speed: 1 };
        else {
          breaks = await sceneBreaks(src);
          const starts = [...lines.map((l, i) => (i ? l.start : 0)), ctaAt];
          const wants = [...lines.map((l) => l.scene ?? l.start), lines[0]?.scene ?? 0];
          const cuts = lineCuts(wants, starts.map((s, i) => ((starts[i + 1] ?? total) - s) * pace), starts, duration, breaks, pace);
          edit = { cuts, total, ctaAt, speed: pace };
        }
        narration = { lines: [...lines, { text: plan.cta, start: ctaAt, end: total }], clips: [cutSound(sound.current.audio!, total)], at: [0] };
      } else if (opt.narration) {
        go("voice");
        void sceneBreaks(src); // 목소리를 만드는 동안 같이 찾는다 (대본 쓸 때 이미 시작했으면 그것을 쓴다)
        // ① 긴 줄은 먼저 한국어 규칙으로 한 줄씩 나눈다 — 나눈 조각마다 따로 읽고 따로 컷
        const subSt = loadActiveVideoTemplate().sub;
        const meas = measurerFor(subSt);
        const mw = lineMaxW(subSt);
        const parts = await fit(plan.lines.flatMap((l) => {
          const ps = breakKorean(l.text, meas, mw, lineChars());
          const span = Math.max(0.8, l.end - l.start);
          return ps.map((text, j) => ({ text, scene: (l.scene ?? l.start) + (j * Math.min(1.5, span)) / Math.max(1, ps.length) }));
        }), "voice");
        // ② 이어지는 줄은 한 문장으로 묶어 통째로 읽는다 (줄마다 따로 읽으면 말이 뚝뚝 끊긴다). 마지막은 댓글 안내 — 따로 한 문장
        const spoken = parts.map((p) => forSpeech(p.text));
        const sents = groupLines(spoken);
        const audio = await speakOwn([...sents.map((x) => x.text), forSpeech(plan.cta)], opt.voice, (f, text) => prog.tick("voice", f * 0.6, text));
        prog.tick("voice", 0.6, "말 사이 빈 곳만 자르는 중");
        const raw = audio.every(Boolean) ? await decodeClips(audio) : [];
        if (raw.length === sents.length + 1) {
          // ③ 앞뒤와 긴 쉼만 자르고(짧은 숨은 남김) 빠르기(설정)를 맞춘다 — 음 높이는 그대로
          const speed = voiceBase(opt.voice) * Math.min(1.8, Math.max(0.8, opt.speed || DEFAULT_SPEED));
          const inner: number[][] = [];
          const clips = raw.map((b, k) => {
            const y = louder(trimBreaths(b.getChannelData(0), b.sampleRate, speed), undefined, b.sampleRate);
            inner.push(sents[k] ? lineStarts(y, b.sampleRate, spoken.slice(sents[k].from, sents[k].to)) : [0]);
            const nb = new AudioBuffer({ length: Math.max(1, y.length), sampleRate: b.sampleRate, numberOfChannels: 1 });
            nb.copyToChannel(y as Float32Array<ArrayBuffer>, 0);
            return nb;
          });
          // ④ 문장 사이는 숨 한 번만 두고 이어 놓기, 댓글 안내는 끝까지 읽고 0.4초 뒤 끝. 줄 시작 = 문장 시작 + 문장 안 자리
          const lay = layout(clips.map((c) => c.duration), BREATH.between);
          const total = lay.total!;
          const ctaAt = lay[lay.length - 1].start;
          const starts = lay.flatMap((x, k) => inner[k].map((t) => x.start + t));
          lines = parts.map((p, i) => ({ text: p.text, start: starts[i], end: starts[i + 1], scene: p.scene }));
          breaks = await sceneBreaks(src);
          // ⑤ 컷: 줄마다 AI 가 고른 장면, 같은 장면 반복 없이. 댓글 안내 컷은 첫 줄(후킹) 장면 근처 = 제품이 잘 보이는 곳
          const durs = starts.map((st, i) => (starts[i + 1] ?? total) - st);
          // 소스는 영상 빠르기(기본 1.2배)로 재생 — 한 컷이 쓰는 소스 길이 = 화면 길이 × 빠르기
          const cuts = lineCuts([...parts.map((p) => p.scene), parts[0]?.scene ?? 0], durs.map((d) => d * pace), starts, duration, breaks, pace);
          edit = { cuts, total, ctaAt, speed: pace };
          narration = { lines: [...lines, { text: plan.cta, start: ctaAt, end: total }], clips, at: lay.map((x) => x.start) };
        }
        prog.set("voice", "done");
      }

      go("render");
      // 고른 디자인 템플릿 그대로 (글꼴을 먼저 받아 둬야 캔버스에 제대로 그려진다)
      const tpl = loadActiveVideoTemplate();
      await loadFonts([tpl.hook, tpl.sub, tpl.cta].map((x) => ({ id: x.font, w: x.weight })).concat([{ id: tpl.wm.font, w: 700 }], tpl.adFont ? [{ id: tpl.adFont, w: 400 }] : []), `${plan.hook.join(" ")} ${plan.cta} @`).catch(() => {});
      const wm = loadWatermark();
      const wmLogo = wm.logo ? await loadImage(wm.logo).catch(() => null) : null;
      // 자막은 무조건 한 줄 — 넘치는 줄은 어절에서 나눠 시간을 나눈 여러 개의 한 줄 자막으로 (글자 크기는 그대로)
      const subs = splitTimed(lines, measurerFor(tpl.sub), lineMaxW(tpl.sub));
      const adNow = loadAd();
      const overlay: Overlay = { hook: plan.hook, subtitles: subs, cta: plan.cta, ad: adNow.on, adStyle: adNow, boxes, tpl, wmText: wm.text, wmLogo, ctaAt: edit?.ctaAt };
      /** 굽기 + 자동 검사 — 말 사이 빈 곳(0.15초 넘게), 댓글 안내가 끝까지 나왔는지, 컷 수 = 자막 수, 같은 장면 반복 */
      const bake = async (cuts?: Cut[]) => {
        const r =
          narration && edit && cuts
            ? await renderEdited(src, overlay, narration, cuts, edit.total, (f) => prog.tick("render", f), edit.speed)
            : await renderVideo(src, overlay, narration, (f) => prog.tick("render", f));
        let ck: Made["check"] = null;
        if (narration && edit && cuts) {
          const c = quiet ? null : await checkSilence(r.blob); // 원본 소리는 조용한 순간이 있어도 정상
          const stall = "stall" in r ? Number(r.stall) || 0 : 0;
          if (c) ck = { gaps: c.gaps.length, length: c.length, ctaFull: ctaPlayedFull(c.lastVoiceEnd, edit.total), cuts: cuts.length, subs: narration.lines.length, repeats: repeatedCuts(cuts), flash: flashCuts(cuts, breaks), stalled: stall > STALL_SEC };
          if (quiet) ck = { gaps: 0, length: edit.total, ctaFull: true, cuts: cuts.length, subs: narration.lines.length, repeats: single ? 0 : repeatedCuts(cuts), stalled: stall > STALL_SEC };
        }
        return { ...r, check: ck };
      };
      // 굽기 전에 실제로 나갈 컷을 심사 (말과 맞는지·화질·흐름 1~5) — 낮은 컷은 나아질 때만 바꾼다
      let review: Made["review"] = null;
      if (narration && edit && cands.length && !(quiet && single)) {
        try {
          prog.tick("render", 0, "굽기 전에 컷마다 말과 화면이 맞는지 보는 중");
          const r = await reviewCuts({ src, cuts: edit.cuts, texts: narration.lines.map((l) => l.text), dur: duration, breaks, cands, vspeed: pace });
          edit = { ...edit, cuts: r.cuts };
          review = r.review;
        } catch (e) {
          console.warn("[review]", e);
        }
      }
      let baked = await bake(edit?.cuts);
      // 화면이 멈췄거나(탭 전환·화면 꺼짐) 댓글 안내가 잘렸으면 한 번 더 굽는다 — 탭이 보일 때까지 기다렸다가
      if (narration && edit && baked.check && (baked.check.stalled || !baked.check.ctaFull)) {
        prog.set("render", "run");
        prog.tick("render", 0, "완성본 화면이 멈춰서 다시 굽는 중 — 이 탭을 띄워 둔 채 기다려 주세요");
        if (document.hidden)
          await new Promise<void>((r) => {
            const done = () => {
              document.removeEventListener("visibilitychange", f);
              r();
            };
            const f = () => !document.hidden && done();
            document.addEventListener("visibilitychange", f);
            setTimeout(done, 60_000); // 1분 안에 안 돌아오면 그냥 (워커 타이머라 뒤 탭에서도 대부분 괜찮음)
          });
        baked = await bake(edit.cuts);
      }
      const { blob, ext, check } = baked;
      if (check) console.info("[check]", check, review);
      prog.set("render", "done");

      go("finish");
      const out = URL.createObjectURL(blob);
      prog.set("finish", "done");
      setMade({ src, plan: { ...plan, lines }, boxes, duration, url: out, ext, check, review, frames: cands, quiet, single, caption });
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

  /** 찾은 틱톡 영상 하나 받기 → 소스 (세로 영상만) */
  /** 이 브라우저가 HEVC(H.265) 영상을 재생할 수 있는지 — 틱톡 고화질판(hdplay)이 대개 HEVC */
  const canHevc = () => {
    try {
      return !!document.createElement("video").canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"');
    } catch {
      return false;
    }
  };
  /** 주소 하나 받기 → blob 주소 (받은 만큼 실제 %) */
  const pull = async (u: string, onFrac: (x: number) => void): Promise<string | null> => {
    const res = await fetch(`/api/video/file?u=${encodeURIComponent(u)}`);
    if (!res.ok || !res.body) return null;
    const total = Number(res.headers.get("content-length") || 0);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (total) onFrac(Math.min(1, got / total));
    }
    return URL.createObjectURL(new Blob(parts as BlobPart[], { type: "video/mp4" }));
  };
  /** 찾은 틱톡 영상 하나 받기 → 소스. 고화질판(있고 재생되면) 먼저, 세로 영상만, 박힌 글자 양도 잰다 */
  const fetchFound = async (f: FoundVideo, onFrac: (x: number) => void): Promise<Src | null> => {
    const urls: string[] = [];
    const viaHelper = f.platform === "xhs" || f.platform === "douyin";
    if (viaHelper) {
      // 샤오홍슈·도우인 — 도우미가 내 컴퓨터에서 받아 넘겨 준다 (도우인은 안 되면 공개 공유 페이지로 한 번 더)
      const b = await helperFetch({ platform: f.platform as "xhs" | "douyin", url: f.url, play: f.play }, onFrac);
      if (b) urls.push(b);
      else if (f.platform === "douyin") {
        const d = await download(f.url, onFrac).catch(() => null);
        if (d) urls.push(d.src);
      }
    } else if (canHevc()) {
      const hd = await postJson<{ hdplay: string | null }>("/api/video/hd", { url: f.url }).catch(() => null);
      if (hd?.hdplay) urls.push(hd.hdplay);
    }
    if (!viaHelper) urls.push(f.play);
    for (const u of urls) {
      const src = u.startsWith("blob:") ? u : await pull(u, onFrac).catch(() => null);
      if (!src) continue;
      try {
        const v = await loadVideo(src);
        if (!v.videoWidth) throw new Error("재생 불가");
        const vertical = v.videoHeight >= v.videoWidth * 0.9;
        if (!vertical) throw new Error("가로 영상");
        const size = `${v.videoWidth}×${v.videoHeight}`;
        const text = await textCoverage(v);
        v.removeAttribute("src");
        v.load();
        const { thumb, duration } = await sourceThumb(src);
        const where = f.platform && f.platform !== "tiktok" ? HELPER_NAME[f.platform] : "틱톡";
        return { id: viaHelper ? f.id : `tt-${f.id}`, src, name: f.title ? `${viaHelper ? `${where} · ` : ""}${f.title}` : `${where} @${f.author}`, thumb, duration, text, size };
      } catch {
        URL.revokeObjectURL(src);
      }
    }
    return null;
  };

  /**
   * 각색하기 ▶ (한 번에) — 원본 릴스 → 검색어 → 틱톡에서 같은 제품 영상 찾기 → 잘 나온 것 자동으로 골라 받기 → 이어 붙이기 → 대본·목소리·자막 → 끝.
   * 설정에서 '자동으로 고르기'를 끄면 받은 뒤 소스 화면에서 멈춘다.
   */
  const autoRun = async (target = url) => {
    setError(null);
    setFailAt(null);
    setRunning(true);
    setShowProg(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (made) URL.revokeObjectURL(made.url);
    setMade(null);
    const voice = opt.narration ? "wait" : "skip";
    const tail = opt.autoPick
      ? { clean: opt.clean !== false ? "wait" : "skip", join: "wait", analyze: "wait", script: "wait", voice, render: "wait", finish: "wait" }
      : { clean: "skip", join: "skip", analyze: "skip", script: "skip", voice: "skip", render: "skip", finish: "skip" };
    prog.begin({ fetch: "run", look: "wait", terms: "wait", search: "wait", download: "wait", ...tail } as Record<StepKey, "wait" | "run" | "skip">);
    let at: StepKey = "fetch";
    const go = (k: StepKey) => {
      at = k;
      prog.set(k, "run");
    };
    try {
      const { src: refSrc, caption } = await download(target, (f) => prog.tick("fetch", f));
      sound.current = { audio: null, quiet: false };
      // 원본이 말 없이 소리와 자막만 있는 영상인지 — 소스를 찾는 동안 같이 듣는다
      const listening = opt.narration && opt.keepSound !== false ? hear(refSrc, caption) : null;
      prog.set("fetch", "done");

      go("look");
      const v = await loadVideo(refSrc);
      const refDur = v.duration || 20;
      const a = await analyzeVideo(v, (f) => prog.tick("look", f));
      prog.set("look", "done");

      go("terms");
      const step = Math.max(1, Math.floor(a.frames.length / 8));
      const t = await postJson<SearchTerms>("/api/video/terms", { frames: a.frames.filter((_, i) => i % step === 0).slice(0, 8).map((f) => ({ t: f.t, dataUrl: f.small })), caption });
      if (t.notProduct) {
        // 파는 물건이 없는 영상 — 배경에 보이는 물건을 제품으로 지어내지 않고 여기서 멈춘다 (운영 12/29: 떡국 레시피가 라면 냄비 광고가 됨)
        URL.revokeObjectURL(refSrc);
        setError(`이 영상은 물건을 소개하는 영상이 아니라 '${t.notProduct}' 영상이에요. 그대로 만들면 엉뚱한 제품 광고가 되어서 멈췄어요. 물건을 소개하는 다른 영상 주소를 넣어 주세요.`);
        setMode("home");
        setShowProg(false);
        setRunning(false);
        window.scrollTo({ top: 0 });
        return;
      }
      setTerms(t);
      setRef({ caption });
      if (listening) sound.current = await listening;
      if (sound.current.quiet) prog.set("voice", "skip");
      prog.set("terms", "done");

      // 틱톡 검색 — 검색 하나씩 불러서 실제로 몇 번째인지 보여 준다
      go("search");
      setHelperNote(null);
      const n = Math.min(2, t.en.length) + Math.min(3, (t.tags ?? []).length);
      // 기본은 로그인이 필요 없는 틱톡만. 설정에서 켠 사람만 도우미로 샤오홍슈·도우인도 (로그인·사람 확인을 자주 물어서). 샤오홍슈는 로그인해 둔 경우만
      const hs = opt.cn ? await helperStatus() : null;
      const zh = (t.zh ?? []).filter(Boolean).slice(0, 2);
      const more = hs && zh.length ? (["xhs", "douyin"] as const).filter((p) => p === "douyin" || hs.logins[p]) : [];
      const total = n + more.length * zh.length;
      if (!total) throw new Error("검색어를 만들지 못했어요.");
      let all: FoundVideo[] = [];
      let k = 0;
      for (let i = 0; i < n; i++, k++) {
        prog.tick("search", k / total, `틱톡 검색 중 ${k + 1}/${total}`);
        const r = await postJson<{ videos: FoundVideo[] }>("/api/video/find", { en: t.en, tags: t.tags ?? [], product: t.product, duration: refDur, only: i }).catch(() => ({ videos: [] as FoundVideo[] }));
        all = all.concat(r.videos);
      }
      const words = [t.product, ...zh];
      for (const p of more) {
        for (let j = 0; j < zh.length; j++, k++) {
          prog.tick("search", k / total, `${HELPER_NAME[p]} 검색 중 ${k + 1}/${total}`);
          const r = await helperSearch(p, zh[j]);
          if (r.need === "verify" || r.need === "login") {
            // 확인·로그인은 사람이 도우미 창에서 — 대신 풀지 않는다. 이번에는 이 곳을 건너뛰고 나머지로 계속
            setHelperNote(r.message ?? `${HELPER_NAME[p]} 확인이 필요해요. 도우미 창에서 확인해 주세요`);
            prog.tick("search", k / total, r.message ?? `${HELPER_NAME[p]} 확인이 필요해요. 도우미 창에서 확인해 주세요`);
            k += zh.length - j - 1;
            break;
          }
          all = all.concat(
            r.videos
              .filter((v) => !/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(v.title) && (!v.duration || (v.duration >= 5 && v.duration <= 90)))
              .map((v) => ({ id: `${p}-${v.id}`, title: v.title, cover: v.cover, duration: v.duration, plays: v.plays || 0, likes: v.likes, author: v.author, url: v.url, play: v.play, score: helperScore(v, words, refDur), platform: p })),
          );
        }
      }
      const ranked = more.length ? mixFound(all) : rankFound(all);
      setFound(ranked);
      if (!ranked.length) throw new Error(more.length ? "틱톡·샤오홍슈·도우인에서 같은 제품 영상을 찾지 못했어요." : "틱톡에서 같은 제품 영상을 찾지 못했어요.");
      prog.set("search", "done");

      // 위에서부터 세로 영상 AUTO_PICK 개 받기 (안 되는 건 건너뛰고 다음 것)
      go("download");
      // 지우기보다 처음부터 '같은 제품 + 깨끗한' 영상을 고른다: 여러 개를 받아 얼마나 지저분한지(박힌 글자·스티커·흐린 띠·이상한 비율) 재고,
      // 원본 장면과 견줘 같은 제품인지 AI 로 확인한다. 같은 짜깁기 영상이 다 차지하지 않게 계정·제목마다 하나씩만.
      const canMess = await canClean();
      const seen = new Set<string>();
      const tries = ranked
        .filter((f) => {
          const keys = [`@${f.author || f.id}`, f.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 60) || f.id];
          const dup = keys.some((x) => seen.has(x));
          keys.forEach((x) => seen.add(x));
          return !dup;
        })
        .slice(0, 26);
      type Cand = Src & { mess: number; moving: boolean; sheet: string; same: number };
      const pool: Cand[] = [];
      const got: Src[] = [];
      const seenPics: Uint8ClampedArray[] = [];
      const looked = new Set<string>();
      let failed: Error | null = null;
      const footage = () => got.reduce((n, x) => n + rangeSec(x.use ?? []), 0);
      const BATCH = 3; // 세 개씩 같이 받는다
      const near = Math.max(1, Math.floor(a.frames.length / 4));
      const ref = a.frames.filter((_, i) => i % near === 0).slice(0, 4).map((f) => f.small);
      // 먼저 14개, 깨끗한 영상이 모자라면(떠다니는 워터마크·큰 자막으로 많이 걸러짐) 나머지도 살펴본다
      for (const [from, to] of [[0, 14], [14, 26]]) {
        const part = tries.slice(from, to);
        const fresh: Cand[] = [];
        for (let k = 0; k < part.length; k += BATCH) {
          prog.tick("download", ((from + k) / tries.length) * 0.9, `후보 영상 살펴보는 중 ${from + k}/${tries.length} (글자·스티커·워터마크 없는 깨끗한 영상 찾기)`);
          const list = await Promise.all(part.slice(k, k + BATCH).map((f) => fetchFound(f, () => {}).catch(() => null)));
          for (const s of list) {
            if (!s) continue;
            const m = canMess ? await sourceMess(s.src).catch(() => null) : null;
            fresh.push({ ...s, mess: m ? m.score : (s.text ?? 0) * 1.5, moving: !!m?.moving, sheet: m?.sheet ?? s.thumb, same: 3 });
          }
        }
        if (fresh.length) {
          prog.tick("download", 0.92, "원본과 같은 제품인지 확인하는 중");
          // 확인을 못 했으면 통과시키지 않는다 — 한 번 더 해 보고 안 되면 이유를 보여 준다
          const ask = () => postJson<{ same: number[] }>("/api/video/match", { product: t.product, ref, sheets: fresh.map((x) => x.sheet) });
          const { same } = await ask().catch(ask);
          fresh.forEach((x, i) => (x.same = same[i] ?? 0));
          pool.push(...fresh);
          console.info("[소스]", fresh.map((x) => `${x.name.slice(0, 30)} 지저분 ${x.mess.toFixed(3)}${x.moving ? " 떠다니는 워터마크" : ""} 같은제품 ${x.same}`));
        }
        // 같은 제품 영상도 컷마다 다시 본다: 검은 화면·전환 효과·사진·공장·큰 글자·다른 제품 컷은 빼고 쓸 구간만 모은다
        const list = pool.filter((x) => x.same >= SAME_MIN && !x.moving && x.mess <= MESS_MAX && !looked.has(x.id)).sort((x, y) => Number(x.mess > MESS_OK) - Number(y.mess > MESS_OK) || y.same - x.same || x.mess - y.mess);
        for (const [i, x] of list.entries()) {
          if (got.length >= MAX_PICK || (got.length >= 2 && footage() >= FOOTAGE_ENOUGH)) break;
          prog.tick("download", 0.93, `쓸 수 있는 장면 고르는 중 ${i + 1}/${list.length} (지금까지 ${Math.round(footage())}초)`);
          looked.add(x.id);
          try {
            const use = await usableRanges(x.src, { product: t.product, ref, detect: canMess, maxSec: 20, seen: seenPics });
            if (rangeSec(use) >= 1.5) got.push({ ...x, use });
          } catch (e) {
            failed = e as Error;
          }
        }
        if (footage() >= FOOTAGE_ENOUGH * 0.7) break;
      }
      // 같은 제품 장면이 모자라면 비슷한 다른 제품을 섞지 않고, 원본 릴스에서 글자 없는 컷을 보탠다
      if (footage() < FOOTAGE_ENOUGH * 0.7) {
        prog.tick("download", 0.97, "장면이 모자라 원본 영상에서 깨끗한 컷을 찾는 중");
        try {
          const use = await usableRanges(refSrc, { product: t.product, ref, detect: canMess, maxSec: FOOTAGE_ENOUGH - footage(), seen: seenPics });
          if (rangeSec(use) >= 1.5) {
            const { thumb, duration } = await sourceThumb(refSrc);
            got.push({ id: `ref-${Date.now()}`, src: refSrc, name: "원본 릴스", thumb, duration, use });
          }
        } catch (e) {
          failed = e as Error;
        }
      }
      if (!got.some((g) => g.src === refSrc)) URL.revokeObjectURL(refSrc);
      if (!got.length && failed) throw failed;
      if (!pool.length) throw new Error("찾은 영상을 받지 못했어요.");
      // 쓸 만한 게 없으면 뭉개진 영상을 끝까지 만들지 말고 여기서 멈춰 직접 고르게 한다
      const none = footage() < FOOTAGE_MIN;
      if (none) got.push(...pool.filter((x) => !got.some((g) => g.id === x.id)).sort((x, y) => Number(x.moving) - Number(y.moving) || y.same - x.same || x.mess - y.mess).slice(0, Math.max(0, AUTO_PICK - got.length)));
      pool.filter((x) => !got.some((g) => g.id === x.id)).forEach((x) => URL.revokeObjectURL(x.src));
      if (!got.length) throw new Error("찾은 영상을 받지 못했어요.");
      prog.set("download", "done");
      sources.forEach((x) => URL.revokeObjectURL(x.src));
      setSources(got);
      setPicked(got.map((x) => x.id));

      if (!opt.autoPick || none) {
        if (none) setError("원본과 같은 제품을 깨끗하게 찍은 장면이 모자라요. 그대로 만들면 다른 제품이 섞이거나 지운 자국이 심해서 멈췄어요. 아래에서 다른 영상을 고르거나 직접 올려 주세요. 처음 화면의 '원본 영상 그대로 각색하기'도 쓸 수 있어요.");
        // 직접 고르기 — 소스 화면에서 각색하기를 누를 수 있게 '만드는 중' 상태를 풀어 준다
        lastRun.current = "sources";
        setRunning(false);
        setMode("sources");
        setShowProg(false);
        return;
      }
      lastRun.current = "auto";
      setRunning(false);
      // 컷 편집에 쓸 화면은 넉넉히 (목소리가 보통 25~35초, 같은 장면 반복 없게) — 소스마다 고르게, 최대 48초
      const maxSec = Math.min(48, Math.max(30, refDur));
      await make(target, undefined, got, { perSec: maxSec, maxSec, caption, continued: true });
      setMode("sources"); // '소스 바꿔서 다시 만들기'를 누르면 이 소스들로 돌아온다
    } catch (e) {
      prog.set(at, "fail");
      setFailAt(at);
      setError((e as Error).message);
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
      const { src, caption } = await download(u, () => {});
      const { thumb, duration } = await sourceThumb(src);
      const id = `ln-${Date.now()}`;
      const where = /douyin/.test(u) ? "도우인" : /xiaohongshu|xhslink|rednote/.test(u) ? "샤오홍슈" : /tiktok/.test(u) ? "틱톡" : "링크";
      setSources((s) => [...s, { id, src, name: `${where} · ${caption || u.replace(/^https?:\/\/(www\.)?/, "")}`.slice(0, 60), thumb, duration }]);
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
  const lastRun = useRef<"make" | "auto" | "sources">("make");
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
    if (!url.trim()) return setError("영상 주소를 붙여 넣어 주세요.");
    lastRun.current = "auto";
    void autoRun(url);
  };
  const startSources = () => {
    if (blockedByGate()) return;
    let list = picked.map((id) => sources.find((x) => x.id === id)).filter((x): x is Src => !!x);
    if (!list.length) return setError("각색할 소스를 하나 이상 골라 주세요.");
    lastRun.current = "sources";
    // 고른 영상의 쓸 구간만으로 모자라면, 직접 고른 뜻을 따라 영상 전체를 쓴다
    if (list.reduce((n, x) => n + (x.use ? rangeSec(x.use) : x.duration), 0) < FOOTAGE_MIN) list = list.map((x) => ({ ...x, use: undefined }));
    // 틱톡에서 찾은 소스·링크로 넣은 소스가 섞여 있으면 소스마다 고르게 잘라 40초 안으로, 직접 올린 파일만이면 통째로(최대 90초)
    const auto = list.some((x) => x.id.startsWith("tt-") || x.id.startsWith("ln-"));
    void make(url, undefined, list, auto ? { perSec: list.some((x) => x.use) ? 20 : 40 / list.length, maxSec: 40, caption: ref?.caption ?? "" } : undefined);
  };
  // 소스까지 받은 뒤(이어 붙이기~)에 멈췄으면 받은 소스로 다시, 그 전이면 처음부터
  // 결과 화면 '다시 각색하기' — 소스로 만든 거면 같은 소스로 새 대본
  const retryMade = () => (lastRun.current === "make" ? start() : startSources());
  const retry = () => {
    const after = failAt && ["clean", "join", "analyze", "script", "voice", "render", "finish"].includes(failAt);
    if ((lastRun.current === "auto" || lastRun.current === "sources") && after && picked.length) return startSources();
    return lastRun.current === "auto" ? startFind() : lastRun.current === "sources" ? startSources() : start();
  };
  const start = (link = url) => {
    lastRun.current = "make";
    if (gate) {
      setError(
        gate === "login" ? "먼저 로그인해 주세요." : gate === "code" ? "먼저 마이페이지에서 시크릿 코드를 넣어 주세요." : gate === "blocked" ? "이용이 중지된 계정이에요." : "먼저 API 연결에서 OpenAI API 키를 넣어 주세요.",
      );
      window.scrollTo(0, 0);
      return;
    }
    if (mode === "home" && !link.trim()) return setError("영상 주소를 붙여 넣어 주세요.");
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
    sound.current = { audio: null, quiet: false };
    setFound([]);
  };

  const save = () => {
    if (!made) return;
    const a = document.createElement("a");
    a.href = made.url;
    a.download = `donjakga_${new Date().toLocaleDateString("sv-SE")}.${made.ext}`; // 내 컴퓨터 날짜 (toISOString 은 한국 새벽에 하루 전 날짜)
    a.click();
  };

  const canStart = !running && (mode === "manual" ? !!file : !!url.trim());
  const needKey = error && /API 연결|마이페이지/.test(error);

  const options = (
    <>
    <p className="vv-now">
      {DESIGN === "v2" && opt.narration && OWN_VOICES.some((v) => v.id === opt.voice) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="now-face" src={`/voices/face/${opt.voice}.webp`} alt="" width={44} height={44} />
      ) : (
        "🔊 "
      )}
      <span>AI 목소리: <b>{opt.narration ? voiceLabel(opt.voice) : "꺼짐"}</b></span>
      <Link href="/video/voices"><span className="vv-what">목소리 </span>바꾸기 →</Link>
    </p>
    <PersonaPick />
    <details className="vd-more">
      <summary>설정 (한 번 정하면 계속 그대로)</summary>
      <div className="vd-opts">
        <label>
          <span>댓글 키워드 (마지막 안내: 댓글에 &apos;{opt.keyword.trim() || "나도"}&apos; 남겨주세요)</span>
          <input value={opt.keyword} maxLength={20} placeholder="나도" onChange={(e) => setO({ keyword: e.target.value })} />
        </label>
        <label>
          <span>
            디자인 템플릿 (<Link href="/video/templates">템플릿 꾸미기 →</Link>)
          </span>
          <select
            value={tplId}
            onChange={(e) => {
              setTplId(e.target.value);
              saveActiveVideoTemplate(e.target.value);
            }}
          >
            {tpls.map((t) => (
              <option key={t.id} value={t.id}>
                {t.builtin ? t.name : `⭐ ${t.name}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>워터마크 (내 아이디)</span>
          <input
            type="text"
            value={wmText}
            maxLength={30}
            placeholder="@내아이디"
            onChange={(e) => {
              setWmText(e.target.value);
              saveWatermark({ text: e.target.value });
            }}
          />
        </label>
        <VoicePick voice={opt.voice} speed={opt.speed} disabled={!opt.narration} onChange={(v) => setO(v)} />
        <label>
          <span>영상 빠르기 (소스 화면만, 소리 없음)</span>
          <select value={opt.vspeed} onChange={(e) => setO({ vspeed: Number(e.target.value) })}>
            {VSPEEDS.map((x) => (
              <option key={x} value={x}>
                {x.toFixed(1)}배{x === DEFAULT_VSPEED ? " (기본)" : ""}
              </option>
            ))}
          </select>
        </label>
        <StylePick value={opt.style} onChange={(id) => setO({ style: id as EditStyleId })} />
        <RefPick />
        <label className="vd-check">
          <input type="checkbox" checked={opt.narration} onChange={(e) => setO({ narration: e.target.checked })} /> AI 목소리 넣기 (원본 소리는 빠지고 이 목소리만 들어가요. 끄면 소리 없는 영상)
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={opt.keepSound !== false} disabled={!opt.narration} onChange={(e) => setO({ keepSound: e.target.checked })} /> 말 없이 자막만 나오는 영상은 원본 소리 살리기 (AI가 먼저 들어 보고, 말이 없으면 목소리 대신 자막만 넣어요)
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={ad.on} onChange={(e) => setAd({ on: e.target.checked })} /> 영상에 광고 표시
          {ad.on && (
            <select value={ad.text} onChange={(e) => setAd({ text: e.target.value })} style={{ marginLeft: 8, width: "auto" }} aria-label="광고 표시 문구">
              {AD_TEXTS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </label>
        {!ad.on && <p className="notice small" style={{ margin: 0 }}>⚠️ {AD_OFF_NOTICE}</p>}
        <label className="vd-check">
          <input type="checkbox" checked={opt.autoPick !== false} onChange={(e) => setO({ autoPick: e.target.checked })} /> 소스 자동으로 골라 끝까지 만들기 (끄면 받은 뒤 직접 고르기)
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={opt.clean !== false} onChange={(e) => setO({ clean: e.target.checked })} /> 소스 영상의 원본 글자·자막·워터마크 자동으로 지우기 (크롬·엣지 PC, 처음 한 번 30MB 받기)
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={!!opt.cn} onChange={(e) => setO({ cn: e.target.checked })} /> 도우인·샤오홍슈에서도 찾기 (돈작가 도우미 필요, 로그인·사람 확인을 자주 물어요. 끄면 로그인 없이 틱톡에서만)
        </label>
      </div>
    </details>
    </>
  );
  const loading = showProg && !made;

  return (
    <>
      {/* 만드는 중 — 사진 만들기와 같은 화면 (단계·실제 %·지금 하는 일) */}
      {loading && helperNote && (
        <div className="notice notice-info" role="status" style={{ maxWidth: 720, margin: "0 auto 12px" }}>
          <b>{helperNote}</b>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => void helperShow().catch(() => {})}>도우미 창 보기</button>
            <button className="btn btn-secondary btn-sm" onClick={() => { setO({ cn: false }); setHelperNote(null); }}>다음부터 틱톡에서만 찾기</button>
            <span className="muted small">이번에는 다른 곳에서 찾은 영상으로 계속 만들어요. 확인을 마치면 다음부터 함께 찾아요.</span>
          </div>
        </div>
      )}
      {loading && (
        <ProgressPanel
          {...prog}
          failure={
            failAt && (
              <>
                <b>{VIDEO_PROGRESS.meta[failAt].label} 단계에서 멈췄어요.</b>
                <div>이유: {error}</div>
                <div>해결 방법: {FIX[failAt]}</div>
                <div className="row">
                  <button className="btn btn-primary btn-sm" onClick={retry} disabled={running}>다시 각색하기 ▶</button>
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
        <StudioHero kind="video" title="영상 콘텐츠 만들기" lead="주소만 넣고 각색하기를 누르면 같은 제품 영상을 틱톡에서 찾아, 새 대본·자막·AI 목소리로 완성까지 해 드려요." notice={gateNotice}>

          {error && <div className="notice notice-error" role="alert">{error}</div>}

          <div className="card stack">
            <label className="field-label" htmlFor="url">인스타그램 영상 주소</label>
            <input
              id="url"
              type="url"
              inputMode="url"
              placeholder="여기에 주소 붙여 넣기"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && startFind()}
              autoComplete="off"
            />
            {options}
            <button className="btn btn-primary btn-huge" onClick={startFind} disabled={running}>
              각색하기 ▶
            </button>
            <button className="btn btn-secondary btn-block" onClick={() => start()} disabled={running}>
              원본 영상 그대로 각색하기
            </button>
            <p className="muted small" style={{ margin: 0 }}>
              버튼 한 번이면 끝: 소스 찾기 → 고르기 → 받기 → 이어 붙이기 → 대본·목소리·자막. 주소 얻는 법: 인스타그램 영상 오른쪽 아래 ⋯ (또는 종이비행기) → <b>링크 복사</b>
            </p>
          </div>

          <div style={{ textAlign: "center" }}>
            <button className="link-btn" onClick={() => { setError(null); setMode("manual"); }}>
              주소로 안 되나요? 영상을 직접 올려서 만들기
            </button>
          </div>
        </StudioHero>
      )}

      {!loading && !made && mode === "sources" && (
        <>
          <h1>소스 찾기</h1>
          {gateNotice}
          <p className="lead">쓸 영상을 고르고 각색하기를 누르세요. 틱톡에서 찾은 다른 영상으로 바꾸거나, 내 영상을 올려도 돼요.</p>

          {error && <div className="notice notice-error" role="alert">{error}</div>}


          <section
            className="card stack"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void addFiles(e.dataTransfer.files);
            }}
          >
            <h2 style={{ margin: 0 }}>소스 고르기</h2>
            <label className="btn btn-primary btn-block">
              🎬 영상 고르기 (여러 개 한 번에)
              <input type="file" accept="video/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            <p className="muted small" style={{ margin: 0 }}>PC는 영상 파일을 이 칸에 끌어다 놓아도 돼요. 휴대폰은 갤러리에서 고르면 돼요.</p>
            <div className="vs-link">
              <input type="url" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addLink()} placeholder="또는 도우인·틱톡 영상 링크 붙여 넣기 (샤오홍슈는 대부분 막혀요)" inputMode="url" />
              <button className="btn btn-secondary" onClick={addLink} disabled={!!adding || !link.trim()}>링크로 넣기</button>
            </div>
            {adding && <p className="muted small" style={{ margin: 0 }}>넣는 중… {adding}</p>}

            {found.length > 0 && (
              <details className="vd-more" open={!sources.length}>
                <summary>틱톡에서 찾은 영상 {found.length}개 — 눌러서 넣기</summary>
                <div className="vs-grid" style={{ marginTop: 10 }}>
                  {found.map((f) => {
                    const inUse = sources.some((x) => x.id === `tt-${f.id}`);
                    return (
                      <div key={f.id} className={`vs-card${inUse ? " on" : ""}`}>
                        <button
                          type="button"
                          className="vs-pick"
                          disabled={inUse || !!adding}
                          onClick={async () => {
                            setAdding(f.title || "틱톡 영상");
                            const s = await fetchFound(f, () => {}).catch(() => null);
                            setAdding(null);
                            if (!s) return setError("이 영상은 받지 못했어요 (가로 영상이거나 지워진 영상). 다른 영상을 골라 주세요.");
                            setSources((x) => [...x, s]);
                            setPicked((p) => [...p, s.id]);
                          }}
                          title={f.title}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={f.cover} alt={f.title} referrerPolicy="no-referrer" loading="lazy" />
                          <span className="vs-num">{inUse ? "✓" : "+"}</span>
                          <span className="vs-len">{Math.round(f.duration)}초 · ▶ {f.plays >= 10000 ? `${Math.round(f.plays / 1000) / 10}만` : f.plays}</span>
                        </button>
                        <div className="vs-meta">
                          <small title={f.title}>{f.title || `@${f.author}`}</small>
                          <a className="link-btn" href={f.url} target="_blank" rel="noopener noreferrer">보기</a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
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
            {sources.length > 0 && <p className="muted small" style={{ margin: 0 }}>누르면 고르기/빼기. 숫자 순서대로 이어 붙여요. 틱톡에서 찾은 소스나 링크로 넣은 소스가 있으면 40초 안으로 고르게 잘라 써요.</p>}
          </section>

          <details className="card stack vs-search" open={!sources.length}>
            <summary><h2 style={{ margin: 0, display: "inline" }}>🔎 검색어로 직접 찾기</h2></summary>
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
          </details>

          <section className="card stack">
            <h2 style={{ margin: 0 }}>설정 (선택)</h2>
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
            완성본을 확인하고 자막·대본만 수정하면 돼요. 다 됐으면 아래 초록 버튼을 누르세요.
            <br />
            {made.quiet ? "🎵 원본에 말이 없어서 AI 목소리 없이 원본 소리와 자막만 넣었어요. 음악이 들어 있으면 올릴 때 저작권을 확인해 주세요." : opt.narration ? "🔈 원본 소리는 빠지고 AI 목소리만 들어가요. 인스타에서 음악을 더해 보세요." : "🔇 소리 없이 나와요. 인스타에서 음악을 더해 보세요."}
          </p>
          {alts.length > 1 && (
            <div className="vd-persona-tabs" role="tablist" aria-label="다른 페르소나로 보기">
              <span className="muted small">다른 페르소나로 보기</span>
              <div className="vt-tabs">
                {alts.map((x, i) => {
                  const on = (made.plan.persona?.id ?? alts[0].persona?.id) === x.persona?.id;
                  return (
                    <button
                      key={x.persona?.id ?? i}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      className={`btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`}
                      disabled={running || on}
                      onClick={() => make(url, { src: made.src, plan: x, boxes: made.boxes, duration: made.duration, frames: made.frames })}
                    >
                      {x.persona && <PersonaFace p={allPersonas().find((q) => q.id === x.persona?.id) ?? x.persona} size={26} />}
                      {x.persona?.name ?? `대본 ${i + 1}`}
                      {i === 0 ? " · 추천" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {sound.current.audio && opt.narration && (
            <p style={{ margin: "0 0 12px" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running}
                onClick={() => {
                  sound.current = { ...sound.current, quiet: !made.quiet };
                  void make(url, undefined, undefined, undefined, made);
                }}
              >
                {made.quiet ? "🎙️ AI 목소리로 다시 만들기" : "🎵 원본 소리와 자막만으로 다시 만들기"}
              </button>
            </p>
          )}
          {made.check && (
            <p className="muted small" style={{ margin: "0 0 12px" }}>
              자동 검사: {made.quiet ? "원본 소리 ✓" : `말 사이 빈 곳 ${made.check.gaps === 0 ? "없음 ✓" : `${made.check.gaps}곳 ⚠️`}`} · 길이 {made.check.length.toFixed(1)}초 · 댓글 안내 {made.check.ctaFull ? "끝까지 ✓" : "잘림 ⚠️"}{made.check.stalled ? " · 화면 멈춤 ⚠️ (이 탭을 띄워 둔 채 다시 만들어 주세요)" : ""} · 컷 {made.check.cuts}개 = 자막 {made.check.subs}줄{made.check.repeats ? ` · 겹친 장면 ${made.check.repeats}` : " · 같은 장면 반복 없음"}{made.check.flash ? ` · 번쩍이는 장면 ${made.check.flash} ⚠️` : ""}
              {made.review ? ` · 장면 점수 ${made.review.avg}/5${made.review.swapped ? ` (낮은 장면 ${made.review.swapped}개 바꿈)` : ""}` : ""}
            </p>
          )}
          {!!made.review && (made.review.left > 0 || made.review.avg < 3.5) && (
            <div className="notice notice-error" role="alert">
              <b>{made.review.left > 0 ? `말과 화면이 안 맞는 장면이 ${made.review.left}개 남았어요.` : "장면 점수가 낮아요."}</b> 올리기 전에 꼭 확인해 주세요. 아래 &apos;자막·대본 수정&apos;에서 그 줄을 고치거나, 다른 소스로 다시 만들어 주세요.
            </div>
          )}
          {error && <div className="notice notice-error" role="alert">{error}</div>}

          <section className="card vd-result">
            <div className="vd-result-grid">
              <video className="vd-player" src={made.url} controls playsInline />
              <div className="vd-side">
                <CopyBox title="캡션" rows={11} value={made.plan.caption} onChange={(caption) => setMade({ ...made, plan: { ...made.plan, caption } })} />
                <CopyBox title="고정 댓글" note="올린 뒤 첫 댓글로 달고 고정하세요. 0은 프로필 링크의 상품 번호로 바꾸세요." rows={4} value={made.plan.pinned ?? pinnedFor(made.plan.cta)} onChange={(pinned) => setMade({ ...made, plan: { ...made.plan, pinned } })} />
                <CopyBox title="자동 DM 메시지" note="댓글을 남긴 분께 보내는 글이에요. 위쪽 자동 DM 메뉴에 붙여 넣으세요." rows={8} value={made.plan.dm ?? dmFor()} onChange={(dm) => setMade({ ...made, plan: { ...made.plan, dm } })} />
                <CoverMaker src={made.src} hook={made.plan.hook} at={made.plan.lines[0]?.scene ?? 0} boxes={made.boxes} />
                <details className="vd-more">
                  <summary>자막·대본 수정</summary>
                  <ScriptEditor plan={made.plan} tpl={tpls.find((t) => t.id === tplId) ?? loadActiveVideoTemplate()} onChange={(plan) => setMade({ ...made, plan })} />
                  <button
                    className="btn btn-primary btn-block"
                    disabled={running}
                    onClick={() => make(url, { src: made.src, plan: made.plan, boxes: made.boxes, duration: made.duration, frames: made.frames, timed: true })}
                  >
                    수정한 대로 다시 만들기
                  </button>
                </details>
              </div>
            </div>
          </section>

          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={retryMade} disabled={running}>🔄 다시 각색하기</button>
            {sources.length > 0 && (
              <button className="btn btn-secondary" onClick={() => { if (made) URL.revokeObjectURL(made.url); setMade(null); setMode("sources"); window.scrollTo(0, 0); }} disabled={running}>
                🎬 소스 바꿔서 다시 만들기
              </button>
            )}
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

function ScriptEditor({ plan, tpl, onChange }: { plan: VideoPlan; tpl: VideoTemplate; onChange: (p: VideoPlan) => void }) {
  // 자막은 무조건 한 줄 — 넘치면 경고 + 자동으로 나누기
  const measure = measurerFor(tpl.sub);
  const maxW = lineMaxW(tpl.sub);
  const setLines = (lines: Line[]) => onChange({ ...plan, lines: [...lines].sort((x, y) => x.start - y.start) });
  const setLine = (i: number, p: Partial<Line>) => onChange({ ...plan, lines: plan.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const num = (v: string) => Math.max(0, Math.round((parseFloat(v) || 0) * 10) / 10);
  return (
    <div className="vd-editor">
      <label className="sf-field">
        <span>상단 카피 (두 줄까지 — 둘째 줄은 템플릿 강조색)</span>
        {[0, 1].map((i) => (
          <input
            key={i}
            type="text"
            value={plan.hook[i] ?? ""}
            placeholder={i === 0 ? "첫 줄" : "둘째 줄 (선택)"}
            onChange={(e) => {
              const hook = [plan.hook[0] ?? "", plan.hook[1] ?? ""];
              hook[i] = e.target.value;
              onChange({ ...plan, hook: hook[1] ? hook : [hook[0]] });
            }}
          />
        ))}
      </label>
      <div className="sf-field">
        <span>자막 한 줄씩 (시작·끝 초 — 목소리를 켜면 AI 가 이대로 읽어요)</span>
        {plan.lines.map((l, i) => (
          <div key={i}>
            <div className="vd-line vd-line-timed">
              <input type="number" step={0.1} min={0} value={+l.start.toFixed(1)} aria-label="시작 초" onChange={(e) => setLine(i, { start: num(e.target.value) })} onBlur={() => setLines(plan.lines)} />
              <input type="number" step={0.1} min={0} value={+l.end.toFixed(1)} aria-label="끝 초" onChange={(e) => setLine(i, { end: num(e.target.value) })} />
              <input type="text" value={l.text} onChange={(e) => setLine(i, { text: e.target.value })} aria-invalid={!fits(l.text, measure, maxW)} />
              <button type="button" className="btn btn-secondary btn-sm" aria-label="이 줄 지우기" onClick={() => setLines(plan.lines.filter((_, j) => j !== i))}>
                ✕
              </button>
            </div>
            {!fits(l.text, measure, maxW) && (
              <div className="vd-line-warn">
                ⚠️ 한 줄에 안 들어가요 (자막은 무조건 한 줄)
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setLines([...plan.lines.slice(0, i), ...splitTimed([l], measure, maxW), ...plan.lines.slice(i + 1)])}
                >
                  ✂️ 자동으로 나누기
                </button>
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            const last = plan.lines[plan.lines.length - 1];
            const start = last ? +(last.end || last.start + 2).toFixed(1) : 0;
            setLines([...plan.lines, { text: "", start, end: +(start + 2).toFixed(1) }]);
          }}
        >
          ＋ 자막 줄 추가
        </button>
      </div>
      <label className="sf-field">
        <span>마지막 댓글 안내</span>
        <input type="text" value={plan.cta} onChange={(e) => onChange({ ...plan, cta: e.target.value })} />
      </label>
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });
}

/** 대본 페르소나 — 하나를 고르면 그 페르소나로만 대본을 쓰고 영상을 만든다. 'AI가 알아서'면 6가지로 써 보고 가장 잘 맞는 하나로 */
function PersonaPick() {
  const [list, setList] = useState<Persona[]>([]);
  const [one, setOne] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setList(allPersonas());
    setOne(pickedOne());
  }, []);
  const choose = (id: string | null) => {
    savePicked(id ? [id] : []);
    setOne(id);
    setOpen(false);
  };
  const now = list.find((p) => p.id === one);
  const card = (id: string | null, face: string, name: string, desc: string) => (
    <button key={id ?? "auto"} type="button" role="radio" className={`vp-card ${one === id ? "on" : ""}`} aria-checked={one === id} onClick={() => choose(id)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="vp-face" src={face} alt="" width={160} height={160} loading="lazy" />
      <b>{name}</b>
      <small>{desc}</small>
    </button>
  );
  return (
    <div className="vd-personas">
      <p className="vv-now">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="now-face" src={now ? personaFace(now) : AUTO_FACE} alt="" width={44} height={44} />
        <span>
          대본 페르소나: <b>{now ? now.name : "AI가 알아서 고르기"}</b>
        </span>
        <button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "접기" : <><span className="vv-what">페르소나 </span>바꾸기 →</>}</button>
      </p>
      {open && (
        <div className="vp-picker">
          <p className="hint">고른 페르소나 하나로 대본을 쓰고 영상을 만들어요.</p>
          <div className="vp-cards" role="radiogroup" aria-label="대본 페르소나">
            {card(null, AUTO_FACE, "AI가 알아서 고르기", "기본 6가지로 대본을 써 보고, 장면과 가장 잘 맞는 하나로 만들어요")}
            {list.map((p) => card(p.id, personaFace(p), p.name, p.desc || "설명 없음"))}
          </div>
          <div className="vp-picker-foot">
            <Link className="btn btn-secondary btn-sm" href="/video/personas">페르소나 내용 수정</Link>
          </div>
        </div>
      )}
    </div>
  );
}
