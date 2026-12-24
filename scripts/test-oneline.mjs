// 자막 한 줄 규칙 테스트 — node scripts/test-oneline.mjs  (Node 23+ 는 .ts 를 바로 읽는다)
// 아래 자막·댓글 안내가 두 줄로 그려지면 실패한다.
import assert from "node:assert/strict";
import { layoutLines, maxCharsFor, oneLine, splitOneLine, splitTimed } from "../lib/video/oneline.ts";

// 글자 넓이 흉내: 한글·전각 50px, 그 외(영문·숫자·기호) 28px, 공백 14px — 자막 50px 기준
const measure = (s) => [...s].reduce((w, ch) => w + (ch === " " ? 14 : /[ㄱ-힝]/.test(ch) ? 50 : 28), 0);
const MAX = 780;

let n = 0;
const test = (name, fn) => {
  fn();
  n++;
  console.log("ok", name);
};

test("짧은 자막은 그대로 한 줄", () => {
  assert.deepEqual(splitOneLine("벽에 쭉 붙여주면 돼요", measure, MAX), ["벽에 쭉 붙여주면 돼요"]);
});

test("긴 자막은 여러 개의 한 줄로 나뉘고 모두 넓이 안", () => {
  const parts = splitOneLine("한 번만 써 보면 왜 다들 이것만 찾는지 바로 알게 돼요", measure, MAX);
  assert.ok(parts.length >= 2, "나뉘어야 함");
  for (const p of parts) assert.ok(measure(p) <= MAX, `넘침: ${p}`);
  assert.equal(parts.join(" "), "한 번만 써 보면 왜 다들 이것만 찾는지 바로 알게 돼요", "글자가 빠지면 안 됨");
});

test("나눈 자막은 시간을 이어서 나눠 가진다", () => {
  const out = splitTimed([{ text: "한 번만 써 보면 왜 다들 이것만 찾는지 바로 알게 돼요", start: 4, end: 8 }], measure, MAX);
  assert.ok(out.length >= 2);
  assert.equal(out[0].start, 4);
  assert.equal(out[out.length - 1].end, 8);
  for (let i = 1; i < out.length; i++) assert.equal(out[i].start, out[i - 1].end, "빈틈·겹침 없이");
});

test("띄어쓰기 없는 아주 긴 말도 글자 단위로 나뉨", () => {
  const parts = splitOneLine("가".repeat(40), measure, MAX);
  for (const p of parts) assert.ok(measure(p) <= MAX);
  assert.equal(parts.join(""), "가".repeat(40));
});

test("그리기: 아래 자막은 아무리 길어도 1줄 (2줄이면 실패)", () => {
  const long = "이건 정말 너무너무 길어서 한 줄에 절대 안 들어가는 자막인데 그래도 두 줄이 되면 안 돼요";
  const lines = layoutLines(measure, long, MAX, "bottom");
  assert.equal(lines.length, 1, `두 줄로 그려짐: ${JSON.stringify(lines)}`);
  assert.ok(measure(lines[0]) <= MAX, "한 줄이 넓이를 넘음");
  assert.equal(layoutLines(measure, ["첫 줄", "둘째 줄"], MAX, "bottom").length, 1, "배열로 와도 한 줄");
});

test("그리기: 상단 카피는 두 줄까지 허용", () => {
  assert.equal(layoutLines(measure, ["이거 하나로", "살림 끝났어요"], MAX, "top").length, 2);
});

test("oneLine 안전장치는 넓이 안", () => {
  assert.ok(measure(oneLine("가".repeat(30), measure, MAX)) <= MAX);
});

test("AI 에게 줄 한 줄 글자 수", () => {
  assert.equal(maxCharsFor(measure, MAX), Math.floor(MAX / 50) - 1);
});

console.log(`\n${n}개 통과`);
