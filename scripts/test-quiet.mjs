// 말 없는 영상 규칙 테스트 — npm run test:quiet
import assert from "node:assert/strict";
import { capOmit, hardlySpoken, minQuietLines, quietRange, quietTimes } from "../lib/video/quiet.ts";
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok", name); };
test("효과음뿐이면 말 없음, 내레이션이면 AI 가 한 번 더", () => {
  assert.ok(hardlySpoken("3, 2, 1, GO!", 19));
  assert.ok(hardlySpoken("", 10));
  assert.ok(!hardlySpoken("눈 오는 날마다 차에 쌓인 눈 치우느라 고생하셨죠 이거 하나면 금방 끝나요", 19));
});
test("줄 수는 길이에 맞게", () => {
  assert.equal(quietRange(19, 14).lines, 6);
  assert.equal(quietRange(5, 14).lines, 3);
  assert.equal(quietRange(80, 14).lines, 10);
});
const L = (xs) => xs.map(([scene, text]) => ({ scene, text, start: 0, end: 0 }));
const ok = (r, end) => { assert.equal(r[0].start, 0); r.forEach((l, i) => { assert.ok(l.end > l.start + 0.7, JSON.stringify(l)); if (i) assert.equal(l.start, r[i - 1].end); }); assert.ok(Math.abs(r.at(-1).end - end) < 1e-6); };
test("원본 그대로면 장면이 나올 때 자막, 빈 곳 없이", () => {
  const r = quietTimes(L([[9, "나는 벌써 출발"], [1, "남들 눈 긁을 때"], [13, "차에 하나 두세요"]]), 19, true);
  ok(r, 16.5); assert.equal(r[1].start, 9); assert.equal(r[2].start, 13);
});
test("장면이 뒤에 몰려도 자막이 안 넘친다", () => ok(quietTimes(L([[1, "첫 줄이에요 정말"], [15, "둘째 줄이에요"], [15.5, "셋째 줄이에요"], [16, "넷째 줄이에요"]]), 19, true), 16.5));
test("자리보다 줄이 많으면 줄이고 첫 줄·끝 줄은 남긴다", () => {
  const r = quietTimes(L(Array.from({ length: 12 }, (_, i) => [i, `자막 ${i} 번째 줄이에요`])), 10, false);
  ok(r, 7.5); assert.equal(r[0].text, "자막 0 번째 줄이에요"); assert.equal(r.at(-1).text, "자막 11 번째 줄이에요");
});
test("군더더기를 빼도 목표보다 한 줄까지만 줄어든다", () => {
  assert.equal(minQuietLines(6), 5);
  assert.deepEqual(capOmit([2, 3, 4], 6, 6), [2]);
  assert.deepEqual(capOmit([2, 3], 5, 6), []);
  assert.deepEqual(capOmit([2], 3, 3), []);
  assert.deepEqual(capOmit([2, 3], 4, 6), []);
});
console.log(`${n}개 통과`);
