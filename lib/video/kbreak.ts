/**
 * 한국어 자막 줄 나누기 — 캡컷 자동컷 korean_break.py(형태소 기반 DP, 사용자 정답 15/15 일치)를 브라우저용으로 옮김.
 * 형태소 분석기 대신 어절 끝 모양으로 같은 규칙을 흉내 낸다:
 *  - 문장 끝·연결어미(~는데/~니까/~고/~서/~면) 뒤 → 잘 끊음
 *  - 화제(~는/~은/~도) 뒤, 부사 뒤 → 끊기 좋음
 *  - 관형형(쓰는 | 제품) 안 → 절대 안 끊음
 *  - 구 끝 의존명사(~할 때/~한 후) 뒤 → 강하게 끊음
 *  - 마침표는 지운다. 어절 중간은 자르지 않는다.
 * DP 로 '경계 벌점 + 줄 수 + 목표 길이에서 벗어난 정도' 를 가장 작게.
 */
import type { Measure } from "./oneline";

const CONNECTIVE = new Set(["근데", "그런데", "그래서", "그리고", "하지만", "그러다", "그래도", "그러면", "그러니까", "그니까", "또", "게다가", "왜냐하면", "결국"]);
const ADVERB = new Set([
  "진짜", "정말", "너무", "완전", "바로", "그냥", "딱", "쭉", "확", "훨씬", "생각보다", "이제", "항상", "매일", "자꾸", "계속", "제일", "가장",
  "특히", "사실", "솔직히", "요즘", "드디어", "벌써", "한번", "다시", "꼭", "같이", "직접", "오히려", "심지어", "무조건",
]);
/** 관형형(뒤 명사를 꾸밈) — 이 뒤에서는 끊지 않는다 */
const ETM = /(?:하는|되는|있는|없는|쓰는|주는|보는|먹는|사는|찾는|하던|좋은|같은|많은|작은|큰|높은|낮은|넓은|좁은|예쁜|편한|간편한|깨끗한|할|될|쓸|볼|줄|살|먹을|한|된|던|운|쁜|은 ?것|는 ?것)$/;

const clean = (w: string) => w.replace(/^['"“”‘’]+|['"“”‘’.,!?…。]+$/g, "");

/** 어절 k 뒤에서 끊는 점수 (높을수록 좋은 경계) */
export function breakScore(words: string[], k: number): number {
  const raw = words[k];
  if (/[.!?…。]$/.test(raw)) return 99;
  const w = clean(raw);
  const next = clean(words[k + 1] ?? "");
  let s = 0;
  if (ADVERB.has(w)) s = /(?:는|은|이|가)$/.test(next) ? 5 : 1; // 부사 뒤는 다음이 새 주어일 때만 (자꾸 | 자기가)
  else if (/보다$/.test(w)) s = 0; // 비교 (생각보다 | 훨씬 X)
  else if (/(?:는데|은데|ㄴ데|니까|더니|길래|지만|거든|다면|라면|으면|면)$/.test(w)) s = 7;
  else if (/(?:때|후|뒤|다음|중|동안|덕분에)$/.test(w) && w.length >= 1) s = 7;
  else if (/(?:어요|아요|에요|예요|죠|요|다|네|래|자)$/.test(w)) s = 8;
  else if (/(?:고|서|며|면서|다가|려고|어서|아서|도록|구)$/.test(w)) s = 5;
  else if (ETM.test(w)) s = -20;
  else if (/(?:는|은|도|만)$/.test(w)) s = 6;
  else if (/(?:이|가)$/.test(w) && w.length >= 2) s = 5;
  else if (/(?:게|지|어|아)$/.test(w)) s = 3;
  else if (/(?:에서|에|로|으로|한테|께)$/.test(w)) s = 2;
  else if (/(?:을|를|의|과|와|랑)$/.test(w)) s = 1;
  else if (/^\d/.test(w) && w.length <= 3) s = -2;
  else s = 2;
  if (s > -10) {
    if (CONNECTIVE.has(next)) s += 5;
    else if (/(?:는|은|이|가)$/.test(next) && next.length <= 4) s += 2;
  }
  return s;
}

/**
 * 한 줄에 들어가게 나누기. 길이는 measure 로 재고(템플릿 글자 크기 그대로), 한 줄 넓이 maxW·최대 글자 maxChars 를 넘지 않는다.
 * 짧은 줄은 그대로 둔다.
 */
export function breakKorean(text: string, measure: Measure, maxW: number, maxChars = 16): string[] {
  const t = text.replace(/[.。]+(?=\s|$)/g, "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  const chars = (s: string) => s.replace(/\s/g, "").length;
  if (measure(t) <= maxW && chars(t) <= maxChars) return [t];
  const words = t.split(" ");
  const n = words.length;
  const fits = (i: number, k: number) => {
    const s = words.slice(i, k + 1).join(" ");
    return measure(s) <= maxW && chars(s) <= maxChars;
  };
  const target = Math.min(maxChars * 0.75, 11);
  const cost = new Array(n + 1).fill(Infinity);
  const prev = new Array(n + 1).fill(-1);
  cost[0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let i = k - 1; i >= 0; i--) {
      if (!fits(i, k - 1)) {
        if (k - 1 === i) {
          // 한 어절이 혼자서도 넘치면 그대로 한 줄 (한 줄 넣기 마지막 단계에서 처리)
        } else break;
      }
      // 문장 끝 기호가 줄 가운데 있으면 안 됨
      let inner = false;
      for (let j = i; j < k - 1; j++) if (/[.!?…。]$/.test(words[j])) inner = true;
      if (inner) continue;
      const sc = k === n ? 9 : breakScore(words, k - 1);
      const len = chars(words.slice(i, k).join(" "));
      const c = cost[i] + 4 * (9 - Math.min(9, sc)) + 2 + 0.2 * (len - target) ** 2;
      if (c < cost[k]) {
        cost[k] = c;
        prev[k] = i;
      }
    }
  }
  if (!Number.isFinite(cost[n])) return [t];
  const out: string[] = [];
  for (let k = n; k > 0; k = prev[k]) out.unshift(words.slice(prev[k], k).join(" "));
  return out;
}
