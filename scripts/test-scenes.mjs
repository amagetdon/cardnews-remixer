// 소스 컷 고르기 규칙 테스트 — npm run test:scenes
import assert from "node:assert/strict";
import { SHOT_MIN, deadShot, inRanges, keepRanges, rangeSec, footageSpeed, samePic, shotOk, shotRanges, shotTimes, shotWindows } from "../lib/video/usable.ts";
import { planCuts } from "../lib/video/shots.ts";
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok", name); };
const J = (same, kind = "demo", clean = 5) => ({ same, kind, clean });
const img = (f) => Uint8ClampedArray.from({ length: 36 * 64 * 4 }, (_, i) => (i % 4 === 3 ? 255 : f(i >> 2)));
test("짧은 컷은 빼고, 경계는 비키고, 긴 컷은 나눈다", () => {
  const r = shotRanges([2, 2.5, 6], 16);
  assert.ok(!r.some(([a]) => a > 2 && a < 2.5));
  assert.ok(r.every(([a, b]) => b - a >= SHOT_MIN && b - a <= 4.001));
  assert.ok(r.filter(([a]) => a >= 6).length >= 3);
  assert.equal(shotRanges([], 0.5).length, 0);
});
test("검은 화면·한 가지 색·멈춘 사진은 바로 버린다", () => {
  const tex = img((i) => (i * 37) % 255);
  assert.equal(deadShot([tex, img(() => 3), tex]), "dark");
  assert.equal(deadShot([img(() => 240)]), "flat");
  assert.equal(deadShot([tex, tex, tex]), "still");
  assert.equal(deadShot([tex, img((i) => (i * 37 + 40) % 255), tex]), null);
});
test("다른 제품·공장·전환 효과·사진·글자 많은 컷·답 없는 컷은 못 쓴다", () => {
  assert.ok(shotOk(J(4)));
  for (const j of [J(3), J(5, "factory"), J(5, "effect"), J(5, "photo"), J(5, "collage"), J(5, "demo", 2), undefined]) assert.ok(!shotOk(j));
});
test("쓸 구간: 이어지면 합치고, 넘치면 점수 높은 컷부터, 순서는 그대로", () => {
  const s = [{ range: [0, 4], judge: J(4) }, { range: [4, 8], judge: J(5) }, { range: [8.1, 10], judge: J(3) }, { range: [10.1, 14], judge: J(5) }];
  assert.deepEqual(keepRanges(s), [[0, 8], [10.1, 14]]);
  assert.deepEqual(keepRanges(s, 6), [[4, 8], [10.1, 14]]);
  assert.ok(Math.abs(rangeSec(keepRanges(s)) - 11.9) < 1e-6);
  assert.ok(inRanges([[1, 2]], 1.5) && !inRanges([[1, 2]], 2));
});
test("컷마다 한 장, 많으면 고르게", () => {
  assert.deepEqual(shotTimes([2], 4).map(Math.round), [1, 3]);
  assert.equal(shotTimes(Array.from({ length: 60 }, (_, i) => i + 1), 61, 24).length, 24);
});
test("자막이 고른 컷을 벗어나지 않는다", () => {
  const breaks = [5, 10, 15, 20, 25];
  const wants = [1, 11, 21, 1];
  const allowed = shotWindows(wants, breaks, 30);
  assert.deepEqual(allowed, [[0, 5], [10, 15], [20, 25]]);
  const cuts = planCuts(wants, [2, 2, 2, 2], [0, 2, 4, 6], 30, { allowed, reuseLast: true, breaks, near: 2 });
  cuts.forEach((c, i) => assert.ok(Math.abs(c.from - wants[i]) <= 3 && inRanges(allowed, c.from), JSON.stringify(cuts)));
});
test("다시 올린 같은 영상은 한 번만, 소스가 짧으면 천천히", () => {
  const a = img((i) => (i * 37) % 255);
  assert.ok(samePic(img((i) => ((i * 37) % 255) + 3), [a]));
  assert.ok(!samePic(img((i) => (i * 91) % 255), [a]) && !samePic(a, []));
  assert.equal(footageSpeed(18, 1.2), 1);
  assert.equal(footageSpeed(40, 1.2), 1.2);
  assert.equal(footageSpeed(10, 1), 1);
});
console.log(`${n}개 통과`);
