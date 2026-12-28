"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadVoiceChoice, saveVoiceChoice } from "@/lib/video/prefs";
import { playVoice, stopVoice } from "@/lib/video/play-voice";
import { OWN_VOICES, VOICES, voiceLabel } from "@/lib/video/shared";
import { DEFAULT_SPEED } from "@/lib/video/voice";

/** 목소리 선택 — 듣고 누르면 영상 만들기 설정에 바로 저장된다 */
export default function VideoVoices() {
  const [cur, setCur] = useState("");
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [now, setNow] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const c = loadVoiceChoice();
    setCur(c.voice);
    setSpeed(c.speed);
    return stopVoice;
  }, []);

  const choose = (id: string) => {
    saveVoiceChoice(id);
    setCur(id);
  };
  const play = async (id: string) => {
    if (now === id) return stopVoice();
    setErr(null);
    setNow(id);
    try {
      await playVoice(id, speed);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setNow((n) => (n === id ? "" : n));
    }
  };
  const card = (v: { id: string; label: string }) => {
    const [name, desc] = v.label.split(" · ");
    const on = cur === v.id;
    return (
      <div key={v.id} className={`vv-card${on ? " on" : ""}`}>
        <div>
          <b>{name}</b>
          <small>{desc}</small>
        </div>
        <div className="vv-btns">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => play(v.id)} aria-label={`${name} 목소리 듣기`}>
            {now === v.id ? "■ 멈춤" : "▶ 듣기"}
          </button>
          <button type="button" className={`btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`} aria-pressed={on} onClick={() => choose(v.id)}>
            {on ? "✓ 쓰는 중" : "이 목소리 쓰기"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <h1>목소리 선택</h1>
      <p className="lead">영상에서 대본을 읽어 줄 목소리예요. 들어 보고 &apos;이 목소리 쓰기&apos;를 누르면 다음 영상부터 바로 써요.</p>
      {cur && (
        <div className="notice">
          지금 쓰는 목소리: <b>{voiceLabel(cur)}</b> · <Link href="/video">영상 만들러 가기 →</Link>
        </div>
      )}
      {err && <div className="notice-error">{err}</div>}
      <h2 className="vv-h">돈작가 목소리 (무료)</h2>
      <div className="vv-grid">{OWN_VOICES.map(card)}</div>
      <h2 className="vv-h">OpenAI 목소리 (내 키 사용)</h2>
      <p className="hint">듣기를 눌러도 내 OpenAI 키로 조금 비용이 들어요.</p>
      <div className="vv-grid">{VOICES.map(card)}</div>
    </>
  );
}
