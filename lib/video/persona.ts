/**
 * 영상 대본 페르소나 — 대본 짜임(구성 단계)·말투·길이·예시·댓글 안내를 묶은 것.
 * 기본 6개(고수비법형·지인추천형·오해반전형·목격충격형·가족반응형·일반형)는 우리가 쓴 것이고, 이용자는 복사해서 고치거나 새로 만들 수 있다.
 * 각색하기는 고른 페르소나마다 대본을 하나씩 동시에 쓰고, 장면과 가장 잘 맞는 것을 고른다(나머지는 '다른 페르소나로 보기').
 * 저장은 내 디자인 템플릿과 같이 이 브라우저(localStorage).
 */
export type Persona = {
  id: string;
  name: string;
  /** 한 줄 설명 */
  desc: string;
  /** 구성 단계 (순서대로) */
  steps: string[];
  /** 말투·첫 줄 쓰는 법·금지어 같은 지시 */
  tone: string;
  /** 길이 — "150~260자" 또는 "20~30초" */
  length: string;
  /** 예시 대본 (줄바꿈 = 자막 줄) */
  example: string;
  /** 댓글 안내. 비우면 설정의 댓글 키워드 문구("댓글에 '나도' 남겨주세요") */
  cta: string;
  /** 쓰면 안 되는 말 (저장 전 검사에서 걸러 다시 쓴다) */
  banned?: string[];
  builtin?: boolean;
  /** 기본 페르소나를 복사해 만든 것이면 그 원본 id ('기본값으로 되돌리기') */
  from?: string;
};

/** 모든 페르소나 공통 규칙 */
export const PERSONA_COMMON =
  "과장 숫자·효능(몇 % 개선, 의학 효과 등) 금지, 이모지 금지, 마침표 없이 짧은 구어체 한 줄씩, 영어는 읽는 소리대로 한글로(AI→에이아이).";

const NO_AD = ["광고", "최저가", "무조건 사세요", "강추", "인생템", "역대급", "완치", "치료", "보장"];

export const BUILTIN_PERSONAS: Persona[] = [
  {
    id: "p-master",
    name: "고수비법형",
    desc: "살림·육아 고수가 몰래 쓰는 비법을 알려 주는 말투",
    steps: ["고수 정체로 후킹 (살림 20년 차가 몰래 쓰는 거)", "다들 잘못하고 있는 방법", "비법 = 이 제품", "써 보는 장면 포인트 2~3개", "덤 꿀팁 하나", "댓글 안내"],
    tone: "자신감 있는 고수의 존댓말('~거든요', '~하세요'). 첫 줄은 고수의 정체 + '몰래/비법/아무도 안 알려 주는'. 가르치듯 하되 잘난 척·남 무시는 금지. 꿀팁은 영상에 보이는 사용법 안에서만.",
    length: "150~260자",
    example:
      "살림 20년 차가 몰래 쓰는 거 알려드릴게요\n다들 걸레 손으로 빨다가 손목 나가잖아요\n저는 이 밀대 하나로 끝내요\n통에 물 받아서 밀대를 꽂고\n발판을 한 번 밟아 주면\n걸레가 빙글빙글 돌면서 빨리고\n한 번 더 밟으면 탈수까지 돼요\n손에 물 하나 안 묻어요\n헤드가 납작해서 침대 밑까지 쏙 들어가고요\n팁 하나 더 드리면\n밀대를 살짝 눕혀서 벽 쪽으로 밀어 보세요\n모서리 먼지까지 한 번에 따라와요",
    cta: "",
    banned: NO_AD,
    builtin: true,
  },
  {
    id: "p-friend",
    name: "지인추천형",
    desc: "친구·언니가 알려 줘서 반신반의하다 써 봤더니 달라진 이야기",
    steps: ["후킹 (불편함·궁금증)", "친구·언니·사촌·회사 동료가 알려 줌", "처음엔 반신반의", "써 보니 달라진 순간", "장점 2~3개", "댓글 안내"],
    tone: "직접 써 본 사람의 친근한 존댓말('~더라구요', '~했어요'). 첫 줄은 명령형+궁금증('~라면 이거 꼭 보세요', '이거 모르면 손해예요'). 알려 준 사람은 한 명만, 구체적으로(회사 언니, 사촌 동생).",
    length: "150~260자",
    example:
      "청소하다 허리 아픈 분들 이거 꼭 보세요\n회사 언니가 알려줘서 써 봤는데\n처음엔 이게 될까 싶었거든요\n근데 한 번 밀어 보고 바로 알았어요\n허리 숙일 일이 아예 없더라구요\n바닥에 대고 쭉 밀기만 하면\n머리카락이랑 먼지가 다 빨려 들어가고\n물걸레까지 한 번에 닦여요\n무게도 가벼워서 한 손으로 들리고\n충전도 거치대에 꽂아 두면 끝이라\n이제 저녁마다 십 분이면 청소 끝나요\n진짜 매일 쓰게 돼요",
    cta: "",
    banned: NO_AD,
    builtin: true,
  },
  {
    id: "p-twist",
    name: "오해반전형",
    desc: "'이거 ○○인 줄 알았죠?' — 겉보기와 다른 진짜 기능으로 뒤집는 구성",
    steps: ["오해 제기 ('이거 ○○인 줄 알았죠')", "사실은 ~예요", "반전 기능 시연", "그래서 좋은 점 2개", "댓글 안내"],
    tone: "장난스럽게 묻고 바로 뒤집는 존댓말. 첫 줄은 반드시 '~인 줄 알았죠' 같은 질문(물음표 없이). 반전은 영상에 실제로 보이는 기능으로만. 반전을 첫 줄에서 미리 말하지 말 것.",
    length: "150~240자",
    example:
      "이거 그냥 컵인 줄 알았죠\n사실 접이식 물병이에요\n다 마시고 나면 이렇게 위에서 꾹 누르면\n손바닥만 하게 납작하게 접혀요\n가방 안에 넣어도 자리를 하나도 안 차지하고\n뚜껑이 딱 잠겨서 물이 안 새요\n뜨거운 물도 넣을 수 있어서\n겨울엔 차 마실 때도 좋더라구요\n캠핑이나 여행 갈 때 하나씩 챙기면\n짐이 진짜 확 줄어요\n색도 여러 가지라 가족끼리 나눠 쓰기 좋아요",
    cta: "",
    banned: NO_AD,
    builtin: true,
  },
  {
    id: "p-shock",
    name: "목격충격형",
    desc: "어디서 보고 충격받은 장면에서 시작해 직접 써 본 결과까지",
    steps: ["목격 후킹 ('○○에서 이거 보고 충격받았어요')", "그게 뭐였냐면", "직접 써 본 결과", "이런 분께 추천", "댓글 안내"],
    tone: "놀란 마음을 담은 생생한 존댓말('진짜 놀랐어요', '~더라구요'). 첫 줄은 장소+목격+놀람. 장소는 흔한 곳(친구 집, 언니네, 카페). 남을 깎아내리지 말 것.",
    length: "150~260자",
    example:
      "친구 집 갔다가 이거 보고 진짜 놀랐어요\n싱크대 밑이 이렇게 깔끔할 수 있나 싶더라구요\n알고 보니 이 2단 정리대 하나였어요\n배수관 피해서 폭을 쭉 늘려 끼우면\n위칸엔 세제 아래칸엔 수세미가 들어가요\n바로 사서 저희 집에도 넣어 봤는데\n문 열자마자 뭐가 어디 있는지 한눈에 보여요\n칸을 앞으로 당기면 안쪽까지 꺼내기 쉽고요\n설치도 공구 없이 오 분이면 끝나요\n주방 좁은 분들은 꼭 해 보세요",
    cta: "",
    banned: NO_AD,
    builtin: true,
  },
  {
    id: "p-family",
    name: "가족반응형",
    desc: "남편·엄마·아이가 이걸 보고 한 말로 시작하는 생활 밀착형",
    steps: ["가족 반응 후킹 ('남편이 이거 보고 한 말')", "가족의 반응·대사", "그게 뭐냐면 = 제품", "제대로 되는 순간", "우리 집이 달라진 점", "댓글 안내"],
    tone: "가족 이야기를 하듯 따뜻하고 재밌는 존댓말. 첫 줄은 '남편이/엄마가/애가 이거 보고 한 말' 꼴. 가족 대사는 짧게 한 줄. 가족을 흉보거나 다투는 이야기는 금지.",
    length: "150~260자",
    example:
      "남편이 이거 보고 한 말 들어 보세요\n이거 왜 이제 샀냐고\n매일 아침 머리 말리느라 십 분씩 걸렸거든요\n이 드라이 타월을 머리에 이렇게 두르고\n단추만 딱 채워 두면\n화장하는 동안 물기가 쫙 빠져 있어요\n드라이기 쓰는 시간이 반으로 줄었어요\n아이도 이제 목욕하고 나면 혼자 두르고 다녀요\n수건처럼 세탁기에 넣고 빨면 되고\n덕분에 우리 집 아침이 진짜 여유로워졌어요",
    cta: "",
    banned: NO_AD,
    builtin: true,
  },
  {
    id: "p-basic",
    name: "일반형",
    desc: "문제 → 제품 → 시연 2~3개 → 이런 분께 추천, 가장 무난한 구성",
    steps: ["불편한 문제로 후킹", "해결하는 제품 소개", "시연 포인트 2~3개", "이런 분께 추천", "댓글 안내"],
    tone: "깔끔하고 친절한 존댓말('~해요', '~돼요'). 첫 줄은 누구나 겪는 불편함을 짧게. 시연은 영상에 보이는 동작 그대로 설명.",
    length: "150~240자",
    example:
      "냉장고 반찬통 매번 쏟아지시죠\n이 냉장고 정리 트레이 하나면 끝나요\n칸마다 반찬통을 쏙쏙 끼워 넣으면\n문을 세게 닫아도 하나도 안 흔들려요\n손잡이를 앞으로 쭉 당기면\n뒤쪽에 있는 반찬까지 한눈에 보이고\n국물이 흘러도 트레이만 빼서 물로 씻으면 돼요\n트레이끼리 위로 쌓을 수 있어서 칸도 넉넉해요\n반찬 많이 해 두는 집이라면\n꼭 하나 써 보세요",
    cta: "",
    banned: NO_AD,
    builtin: true,
  },
];

const KEY = "video.personas.v1";
const PICK = "video.personas.pick";

export function loadUserPersonas(): Persona[] {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(a) ? a.filter((p) => p && p.id && p.name).map(clampPersona) : [];
  } catch {
    return [];
  }
}
export function saveUserPersonas(list: Persona[]) {
  localStorage.setItem(KEY, JSON.stringify(list.map(clampPersona)));
}
export function allPersonas(): Persona[] {
  return [...BUILTIN_PERSONAS, ...(typeof window === "undefined" ? [] : loadUserPersonas())];
}
/** 각색하기에 쓸 페르소나 — 하나를 고르면 그 하나로만, 안 고르면(또는 예전에 여러 개 골라 뒀으면) 기본 6개로 써 보고 AI 가 고른다 */
export function loadPicked(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(PICK) || "null");
    const ids = new Set(allPersonas().map((p) => p.id));
    const ok = Array.isArray(a) ? a.filter((x) => ids.has(x)) : [];
    return ok.length === 1 ? ok : BUILTIN_PERSONAS.map((p) => p.id);
  } catch {
    return BUILTIN_PERSONAS.map((p) => p.id);
  }
}
/** 지금 고른 하나 (null = AI 가 알아서 고르기) */
export const pickedOne = (): string | null => {
  const a = loadPicked();
  return a.length === 1 ? a[0] : null;
};
export function savePicked(ids: string[]) {
  localStorage.setItem(PICK, JSON.stringify(ids));
}

export function clampPersona(p: Persona): Persona {
  const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  return {
    id: s(p.id, 40),
    name: s(p.name, 20) || "내 페르소나",
    desc: s(p.desc, 80).replace(/\s*\(집콕 기본\)/, ""),
    steps: (Array.isArray(p.steps) ? p.steps : []).map((x) => s(x, 80)).filter(Boolean).slice(0, 10),
    tone: s(p.tone, 600),
    length: s(p.length, 20) || "150~260자",
    example: s(p.example, 800),
    cta: s(p.cta, 40),
    banned: (Array.isArray(p.banned) ? p.banned : []).map((x) => s(x, 20).trim()).filter(Boolean).slice(0, 30),
    builtin: !!p.builtin,
    ...(p.from ? { from: s(p.from, 40) } : {}),
  };
}

/**
 * "150~260자" / "20~30초" → 글자 수 범위 (15% 여유). 1.2배 빠르기면 1초에 약 7자.
 */
export function lengthRange(text: string): { min: number; max: number } {
  const m = String(text).match(/(\d+)\s*[~\-–]\s*(\d+)\s*(자|초)?/) || String(text).match(/(\d+)()\s*(자|초)?/);
  let lo = Number(m?.[1]) || 150;
  let hi = Number(m?.[2]) || lo;
  if (m?.[3] === "초") {
    lo *= 7;
    hi *= 7;
  }
  if (hi < lo) [lo, hi] = [hi, lo];
  return { min: Math.round(lo * 0.85), max: Math.round(hi * 1.15) };
}

/** 원본에서 40자 넘게 그대로 옮긴 곳이 있는지 (띄어쓰기·문장부호 빼고) */
export function copiedRun(a: string, b: string, n = 40): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const x = norm(a);
  const y = norm(b);
  if (x.length < n || y.length < n) return false;
  for (let i = 0; i + n <= x.length; i++) if (y.includes(x.slice(i, i + n))) return true;
  return false;
}
