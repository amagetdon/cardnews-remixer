// 목소리·컷 규칙 테스트 — node scripts/test-voice.mjs (Node 23+ 는 .ts 를 바로 읽는다)
// 말 사이 빈 곳이 남거나, 댓글 안내가 끝까지 안 읽히거나, 같은 장면이 반복되거나, 자막이 규칙과 다르게 나뉘면 실패한다.
import assert from "node:assert/strict";
import { GAP, ctaPlayedFull, innerSilences, layout, polish, stretch, tighten, voicedChunks, forSpeech } from "../lib/video/voice.ts";
import { BREATH, louder, trimBreaths, voiceGaps } from "../lib/video/voice.ts";
import { groupLines, lineStarts } from "../lib/video/sentence.ts";
import { breakKorean } from "../lib/video/kbreak.ts";
import { flashCuts, planCuts, repeatedCuts, sceneWindows } from "../lib/video/shots.ts";
import { findBreaks } from "../lib/video/scenes.ts";

const RATE = 24000;
/** 가짜 말소리: [소리 초, 쉼 초, 소리 초, ...] — 소리는 음성처럼 떨리는 220Hz */
function speech(parts) {
  const total = parts.reduce((a, b) => a + b, 0);
  const x = new Float32Array(Math.round(total * RATE));
  let t = 0;
  parts.forEach((d, i) => {
    const a = Math.round(t * RATE), b = Math.round((t + d) * RATE);
    if (i % 2 === 0) for (let j = a; j < b; j++) x[j] = 0.5 * Math.sin((2 * Math.PI * 220 * j) / RATE) * (0.6 + 0.4 * Math.sin((2 * Math.PI * 4 * j) / RATE));
    else for (let j = a; j < b; j++) x[j] = (Math.random() - 0.5) * 0.004; // 숨소리 수준 잡음
    t += d;
  });
  return x;
}
const sec = (x) => x.length / RATE;
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok", name); };

test("앞뒤·중간 쉼이 잘린다", () => {
  const x = speech([0.5, 0.9, 1.2, 0.6, 0.8, 1.0]); // 앞 0.5 소리? → 첫 항목은 소리, 쉼 0.9 ...
  const y = tighten(speech([0, 0.6, 1.2, 0.8, 0.9, 0.7]), RATE);
  assert.ok(Math.abs(sec(y) - (1.2 + 0.9 + GAP.inner + 0.06)) < 0.12, `길이 ${sec(y)}`);
  assert.equal(innerSilences(y, RATE, 0.3).length, 0);
  assert.ok(voicedChunks(x, RATE).length >= 3);
});

test("1.2배 빠르기 — 길이가 1/1.2", () => {
  const x = speech([3]);
  const y = stretch(x, RATE, 1.2);
  assert.ok(Math.abs(sec(y) - 3 / 1.2) < 0.06, `길이 ${sec(y)}`);
});

test("1.4배(새 기본)·1.8배(최대)도 길이가 1/빠르기", () => {
  const x = speech([3]);
  for (const sp of [1.4, 1.8, 0.8]) {
    const y = stretch(x, RATE, sp);
    assert.ok(Math.abs(sec(y) - 3 / sp) < 0.08, `${sp}배 길이 ${sec(y)}`);
  }
});

test("이어 붙이면 말 사이 빈 곳이 0.15초 이하, 댓글 안내는 끝까지 + 0.4초", () => {
  const clips = [[0.3, 1.4, 0.5], [0.2, 1.1, 0.6], [0.4, 0.9, 0.3], [0.2, 1.6, 0.8]].map((p) => polish(speech([0, ...p]), RATE, 1.2));
  const lay = layout(clips.map(sec));
  const total = lay.total;
  // 실제로 섞어 보고 재기
  const mix = new Float32Array(Math.round(total * RATE));
  clips.forEach((c, i) => mix.set(c, Math.round(lay[i].start * RATE)));
  const gaps = innerSilences(mix, RATE, 0.15);
  assert.equal(gaps.length, 0, `빈 곳 ${JSON.stringify(gaps)}`);
  const cta = lay[lay.length - 1];
  assert.ok(cta.end <= total - 0.39, "댓글 안내가 끝나기 전에 영상이 끝나면 안 됨");
  assert.ok(Math.abs(total - (cta.end + 0.4)) < 1e-6);
});

test("댓글 안내가 잘리는 경우를 잡아낸다 (일부러 짧게)", () => {
  const lay = layout([1, 1, 1.5]);
  const cut = lay.total - 0.6; // 영상을 일찍 끝냈다고 치면
  assert.ok(lay[2].end > cut, "이 경우는 잘린 것으로 판정돼야 함");
});

test("이어지는 줄은 한 문장으로 묶고, 말끝에서만 끊는다", () => {
  const ls = ["수납장 정리 고민이면", "이 선반 한번 보세요", "막상 안에 넣고 보니까", "공간이 두 칸으로 나뉘어", "물건 놓기 좋더라구요", "왜 이제 알았을까"];
  const g = groupLines(ls);
  assert.deepEqual(g.map((x) => [x.from, x.to]), [[0, 2], [2, 5], [5, 6]]);
  assert.equal(g[0].text, "수납장 정리 고민이면, 이 선반 한번 보세요.");
  assert.ok(g[2].text.endsWith("?"));
  assert.deepEqual(groupLines(Array(12).fill("계속 이어지는 말")).flatMap((x) => [...Array(x.to - x.from)]).length, 12);
});

test("문장 소리 안에서 줄이 바뀌는 때를 쉼에서 찾는다", () => {
  const x = speech([1.0, 0.3, 1.4]);
  const st = lineStarts(x, RATE, ["수납장 정리하면", "이 선반을 한번 보세요"]);
  assert.equal(st[0], 0);
  assert.ok(Math.abs(st[1] - 1.3) < 0.06, `줄 시작 ${st[1]}`);
});

test("긴 쉼은 줄이되 숨은 남기고, 빠르기는 지킨다", () => {
  const y = trimBreaths(speech([0, 0.5, 1.2, 0.9, 1.2, 0.6]), RATE, 1.2);
  assert.ok(Math.abs(sec(y) - (2.4 / 1.2 + 0.2)) < 0.12, `길이 ${sec(y)}`);
  assert.equal(innerSilences(y, RATE, 0.2).length, 0);
});

test("소리를 키워도 파형이 찌그러지지 않는다 (지지직 방지)", () => {
  for (const hz of [100, 220]) {
    const x = Float32Array.from({ length: RATE }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / RATE) * (i > RATE / 2 ? 4 : 0.3));
    const y = louder(x, 0.3, RATE);
    assert.ok(y.every((v) => Math.abs(v) <= 0.98));
    let a = 0, b = 0, h = 0; // 뒤쪽 큰 소리의 기본음과 3배음
    for (let i = RATE * 0.6; i < RATE * 0.9; i++) { const t = (2 * Math.PI * hz * i) / RATE; a += y[i] * Math.sin(t); b += y[i] * Math.sin(3 * t); h += y[i] * Math.cos(3 * t); }
    assert.ok(Math.hypot(b, h) < Math.abs(a) * 0.01, "3배음이 생김 = 찌그러짐");
    const z = stretch(x.subarray(RATE / 2), RATE, 1.32);
    let jump = 0;
    for (let i = 1; i < z.length; i++) jump = Math.max(jump, Math.abs(z[i] - z[i - 1]));
    assert.ok(jump < 0.8 * ((2 * Math.PI * hz) / RATE) * 1.5, `이은 자리가 튐 ${jump}`);
  }
});

test("영어는 읽는 소리로, 마침표·이모지는 빼고", () => {
  assert.equal(forSpeech("AI로 DM 보내요."), "에이아이로 디엠 보내요");
  assert.equal(forSpeech("살림 끝났어요 ✨"), "살림 끝났어요");
});

const measure = (s) => [...s].reduce((w, ch) => w + (ch === " " ? 14 : /[ㄱ-힝]/.test(ch) ? 50 : 28), 0);
test("한국어 줄 나누기 — 관형형 안은 안 끊고, 연결어미·화제 뒤에서 끊는다", () => {
  const a = breakKorean("매일 쓰는 제품인데 생각보다 훨씬 간편하더라구요", measure, 780, 16);
  for (const l of a) assert.ok(l.replace(/\s/g, "").length <= 16, l);
  assert.ok(!a.some((l) => l.endsWith("쓰는")), `관형형에서 끊김: ${a.join(" | ")}`);
  assert.equal(a[0], "매일 쓰는 제품인데", a.join(" | "));
  const b = breakKorean("친구가 알려줘서 써 봤는데 진짜 손이 하나도 안 아파요.", measure, 780, 16);
  assert.ok(b.every((l) => !/\.$/.test(l)), "마침표 제거");
  assert.equal(b.join(" "), "친구가 알려줘서 써 봤는데 진짜 손이 하나도 안 아파요");
  console.log("   ", a.join(" | "), "/", b.join(" | "));
});

test("컷: 자막 수 = 컷 수, 같은 장면 반복 없음, 앞 컷과 이어지지 않음", () => {
  const durs = [1.2, 1.0, 1.4, 0.9, 1.1, 1.3, 1.6];
  const starts = durs.reduce((a, d, i) => [...a, i ? a[i - 1] + durs[i - 1] : 0], []);
  const wants = [2, 2.5, 6, 6.2, 11, 14, 2];
  const cuts = planCuts(wants, durs, starts, 20);
  assert.equal(cuts.length, durs.length);
  assert.equal(repeatedCuts(cuts), 0);
  for (let i = 1; i < cuts.length; i++) assert.ok(Math.abs(cuts[i].from - (cuts[i - 1].from + cuts[i - 1].dur)) >= 0.5, `이어짐 ${i}`);
});

test("컷: AI 가 고른 제품 장면 근처에서만 고른다 — 소스 끝 다른 제품 화면으로 안 밀려남 (12/27 초록 띠 CTA)", () => {
  const scenes = [2, 4, 6, 8, 10, 12];
  const durs = [1.8, 1.8, 1.8, 1.8, 1.8, 1.8, 2.5];
  const starts = durs.reduce((a, d, i) => [...a, i ? a[i - 1] + durs[i - 1] : 0], []);
  const allowed = sceneWindows(scenes, 30, 1, 3);
  const cuts = planCuts([...scenes, scenes[0]], durs, starts, 30, { allowed, reuseLast: true });
  assert.equal(cuts.length, durs.length);
  // 소스 끝(25초 뒤 다른 제품)으로는 안 감 — 구간 안, 빈 곳 없으면 원하는 장면 6초 안
  for (const c of cuts) assert.ok(c.from + c.dur <= 22, `다른 제품 쪽으로 감 ${c.from}`);
  // 마지막(댓글 안내) 컷은 후킹 장면(제품이 가장 잘 보이는 곳) 다시 쓰기 허용
  assert.ok(Math.abs(cuts[cuts.length - 1].from - 2) < 0.6, `CTA ${cuts[cuts.length - 1].from}`);
  // 넉넉하면 반복 없음
  const sc2 = [2, 5, 8, 11, 14, 17];
  const c2 = planCuts([...sc2, sc2[0]], durs, starts, 30, { allowed: sceneWindows(sc2, 30, 1, 3), reuseLast: true });
  assert.equal(repeatedCuts(c2), 0);
  for (const c of c2) assert.ok(c.from + c.dur <= 25);
});
test("컷: AI 장면이 몰려 있어도 같은 장면 반복 대신 가까운 빈 곳 (운영 12/27 13컷 중 겹침 10)", () => {
  const scenes = [2, 2.5, 3, 4, 4.2, 5, 6, 6.5, 7, 8, 9, 10];
  const durs = [...scenes.map(() => 1.7), 2.4];
  const starts = durs.reduce((a, d, i) => [...a, i ? a[i - 1] + durs[i - 1] : 0], []);
  const cuts = planCuts([...scenes, scenes[0]], durs, starts, 60, { allowed: sceneWindows(scenes, 60, 1.5, 6), reuseLast: true });
  assert.equal(repeatedCuts(cuts), 0, cuts.map((c) => c.from.toFixed(1)).join(","));
  // 빈 곳이 있어도 댓글 안내 컷은 후킹 장면 그대로
  assert.equal(cuts[cuts.length - 1].from, 2);
  // 가까이 먼저 — 원하는 장면에서 너무 멀리 가지 않음
  cuts.slice(0, -1).forEach((c, i) => assert.ok(Math.abs(c.from - scenes[i]) <= 20, `멀리 감 ${i} ${c.from}`));
});

test("댓글 안내 끝까지 — 마지막 목소리가 예정된 끝까지 와야 통과 (끝에 무음만 있으면 통과하던 문제)", () => {
  // 운영 굳은 영상: 목소리 21.76초에 끊기고 영상은 24.6초 (전체 예정 24.2초)
  assert.equal(ctaPlayedFull(21.76, 24.2), false);
  // 정상: 목소리 끝 22.79초, 예정 23.2초 (끝 여유 0.4초)
  assert.equal(ctaPlayedFull(22.79, 23.2), true);
  assert.equal(ctaPlayedFull(23.2 - GAP.ctaTail - 0.2, 23.2), true);
});

test("완성본 그리기는 워커 타이머로 — 탭이 뒤로 가거나 화면이 꺼져도 화면이 굳지 않게", async () => {
  const fs = await import("node:fs");
  for (const f of ["render.ts", "concat.ts"]) {
    const src = fs.readFileSync(new URL(`../lib/video/${f}`, import.meta.url), "utf8");
    assert.ok(!/requestAnimationFrame\(tick\)/.test(src), `${f} 에 requestAnimationFrame(tick) 남음`);
    assert.ok(/nextFrame\(tick\)/.test(src), f);
  }
  const r = fs.readFileSync(new URL("../lib/video/render.ts", import.meta.url), "utf8");
  assert.ok(/new Worker\(/.test(r) && /stall/.test(r));
  const app = fs.readFileSync(new URL("../components/video/VideoApp.tsx", import.meta.url), "utf8");
  assert.ok(/baked\.check\.stalled \|\| !baked\.check\.ctaFull/.test(app), "멈춤·잘림이면 다시 굽기");
});

test("문장끼리 이어도 0.12초 넘게 비는 곳이 없다 — 틈에 낀 숨소리가 있어도 (운영 12/28: 0.2초 넘는 틈 8곳)", () => {
  const raw = speech([0, 0.3, 1.2, 0.3, 0.9, 0.5]);
  const p = Math.round(1.62 * RATE); // 틈 한가운데 작고 짧은 숨소리
  for (let j = 0; j < 0.02 * RATE; j++) raw[p + j] = 0.03 * Math.sin(j);
  const clips = [raw, speech([0, 0.4, 1.0, 0.2, 0.7, 0.6])].map((x) => trimBreaths(x, RATE));
  const lay = layout(clips.map(sec), BREATH.between);
  const mix = new Float32Array(Math.round(lay.total * RATE));
  clips.forEach((c, i) => mix.set(c, Math.round(lay[i].start * RATE)));
  assert.deepEqual(voiceGaps(mix, RATE, 0.12), []);
  assert.ok(lay[1].end > 3.6, `말소리는 그대로 ${lay[1].end}`);
});

{
  // 운영 12/28 소스에서 실제로 잰 장면 바뀜 시각 — 예전에는 11컷 중 6컷에서 다른 장면이 번쩍였다
  const breaks = [0.053, 1.54, 2.275, 2.949, 4.051, 6.44, 8.181, 8.776, 10.115, 10.281, 10.308, 10.404, 10.518, 18.804, 20.309, 21.079, 21.814, 23.17, 23.24, 23.319, 23.634, 23.704, 23.748, 23.818, 24.649, 27.108];
  const wants = [1.4, 4.3, 15.7, 18.5, 24.2, 27.1, 21.4, 12.8, 10, 6.7, 1.4];
  const durs = [1.8, 3.0, 1.7, 1.7, 1.8, 1.9, 2.0, 2.1, 1.8, 1.7, 2.0];
  const starts = durs.map((_, i) => durs.slice(0, i).reduce((a, d) => a + d, 0));
  const allowed = sceneWindows(wants.slice(0, -1), 28.5, 1.5, 6);
  test("컷: 소스 안의 장면 경계에 걸려 다른 장면이 번쩍이지 않는다", () => {
    assert.ok(flashCuts(planCuts(wants, durs, starts, 28.5, { allowed, reuseLast: true }), breaks) >= 4);
    const cuts = planCuts(wants, durs, starts, 28.5, { allowed, reuseLast: true, breaks });
    assert.equal(flashCuts(cuts, breaks), 0);
    assert.equal(repeatedCuts(cuts), 0);
  });
  const shot = async (t) => new Uint8Array(30).fill(60 * (breaks.slice(1, 6).filter((b) => b <= t).length % 2) + 40);
  const found = await findBreaks(shot, 7);
  test("장면이 바뀌는 시각을 한 프레임 안으로 찾는다", () => {
    assert.equal(found.length, 5);
    found.forEach((f, i) => assert.ok(Math.abs(f - breaks[i + 1]) < 0.02, `${f}`));
  });
}

console.log(`\n${n}개 통과`);
