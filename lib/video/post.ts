/**
 * 릴스에 같이 올리는 글 — 캡션·고정 댓글·자동 DM.
 * 구조는 집콕(@zip.kok_) 릴스 7개(조회 84만·20만 포함)를 직접 보고 맞췄다 (12/28):
 *   이모지+후킹 한 줄 → 바로 아래 댓글 안내 → 공감 상황·제품 동작·좋은 점 한 단락 → 마지막 댓글 안내
 */
import { PRODUCT_PINNED_COMMENT } from "../caption";
import { PRODUCT_DM } from "../dm";

/** 댓글 안내 → 키워드 (없으면 기본 '나도') */
export const keywordOf = (cta: string): string => cta.match(/['‘"“💙]([^'’"”💙]{1,20})['’"”💙]/u)?.[1]?.trim() || "나도";
/** 캡션 둘째 줄 — 파란 하트로 키워드가 눈에 띄게. 키워드 모양이 아닌 안내(페르소나가 따로 정한 문구)는 그대로 */
export const captionCta = (cta: string): string => (/['‘"“][^'’"”]{1,20}['’"”]/.test(cta) && /댓글/.test(cta) && /남겨/.test(cta) ? `댓글에 💙${keywordOf(cta)}💙 남겨주세요!` : cta);
export const CAPTION_END = "💬 궁금하신 분들은 댓글 남겨주세요 👉";

/** 프로필 링크에서 찾을 짧은 제품 단어 ('0' 은 이용자가 자기 상품 번호로 바꾼다) */
const fill = (s: string, word: string) => s.replace(/제품명/g, word.trim() || "제품명");
export const pinnedFor = (cta: string, word = ""): string => fill(PRODUCT_PINNED_COMMENT, word).replace("'나도'", `💙${keywordOf(cta)}💙`);
export const dmFor = (word = ""): string => fill(PRODUCT_DM, word);

/** AI 에게 주는 캡션 쓰는 법 */
export const CAPTION_RULE =
  "인스타 캡션. 첫 줄 = 이모지 1개로 시작하는 후킹 한 줄(25자 안팎, 이 제품이 필요한 사람이 '내 얘기네' 하게. 예: '🍼 요즘 육아 잘하는 엄마들의 필수템!', '🎄 크리스마스 트리 없어도 돼요!'). " +
  "그다음 빈 줄, 본문 한 단락(3~4문장, 띄어쓰기 포함 130~220자): ① 누구나 겪는 불편한 상황을 콕 집어 공감('~하다 보면 ~잖아요😂', '매번 ~라 고민이었는데🥹') ② '그런데 이건'으로 이어서 영상에 보이는 제품 동작 하나를 구체적으로 ③ 그래서 뭐가 편해지는지, 언제 쓰기 좋은지 ④ 가볍게 권하며 끝('~라면 꼭 눈여겨보세요💗'). " +
  "문장 끝 이모지는 단락 전체에 2~4개. 친한 사람에게 말하듯 '~더라구요/~잖아요/~해요'. '다른 느낌이 나요', '모습도 볼 수 있죠'처럼 화면만 설명하는 밋밋한 문장 금지. " +
  "영상·원본에 없는 가격·효능·인기 숫자는 지어내지 않기. 댓글 안내·해시태그·[광고]·쿠팡 파트너스 고지는 쓰지 말 것(앱이 붙임).";
export const WORD_RULE = "프로필 링크 검색용 제품 단어. 띄어쓰기 없는 2~5글자 한국어 명사 하나 (예: 압축봉, 이유식병, 자석젤)";
