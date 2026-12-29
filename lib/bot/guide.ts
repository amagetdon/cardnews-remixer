/**
 * 돈어시가 아는 것 — 자주 막히는 질문과 답, 갈 수 있는 화면.
 * 키가 없는 사람에게는 여기 답을 그대로 보여 주고, 키가 있는 사람은 AI 가 이 내용만 근거로 답한다.
 * 화면 이름이나 하는 법이 바뀌면 이 파일도 같이 고친다. 답은 실제 화면의 안내문과 같아야 한다.
 */
export const PAGES = {
  photo: { label: "사진 만들기", href: "/" },
  photoHot: { label: "사진 인기 게시물", href: "/hot" },
  photoTemplates: { label: "사진 디자인 템플릿", href: "/templates" },
  video: { label: "영상 만들기", href: "/video" },
  videoHot: { label: "영상 인기 게시물", href: "/video/hot" },
  videoTemplates: { label: "영상 디자인 템플릿", href: "/video/templates" },
  personas: { label: "페르소나 설정", href: "/video/personas" },
  voices: { label: "목소리 선택", href: "/video/voices" },
  autodm: { label: "자동 DM", href: "/autodm" },
  bio: { label: "내 페이지", href: "/bio" },
  connect: { label: "API 연결", href: "/connect" },
  helper: { label: "돈작가 도우미 설치", href: "/connect#helper" },
  mypage: { label: "마이페이지", href: "/mypage" },
  openaiKeys: { label: "OpenAI 키 만들기", href: "https://platform.openai.com/api-keys" },
  openaiBilling: { label: "OpenAI 충전하기", href: "https://platform.openai.com/settings/organization/billing/overview" },
  openaiVerify: { label: "OpenAI 본인 인증", href: "https://platform.openai.com/settings/organization/general" },
} as const;
export type PageId = keyof typeof PAGES;
export const PAGE_IDS = Object.keys(PAGES) as [PageId, ...PageId[]];

export type Faq = { id: string; q: string; keys: string[]; a: string; links: PageId[] };

export const FAQS: Faq[] = [
  { id: "start", q: "처음인데 뭐부터 해요?", keys: ["처음", "시작", "순서", "뭐부터", "사용법", "어떻게 써"], links: ["mypage", "connect", "video"],
    a: "세 단계면 돼요.\n1. 마이페이지에서 받은 시크릿 코드를 넣어요.\n2. API 연결에서 내 OpenAI API 키를 넣어요.\n3. 사진 만들기나 영상 만들기에 인스타그램 주소를 붙여 넣고 버튼을 눌러요." },
  { id: "key", q: "API 키는 어떻게 받아요?", keys: ["api", "키", "발급", "오픈ai", "openai", "sk-", "연결"], links: ["openaiKeys", "connect"],
    a: "1. OpenAI에 가입하고 로그인해요.\n2. 충전 화면에서 카드를 등록하고 5달러만 충전해요. 자동 충전(auto-reload)이 켜져 있으니 원하지 않으면 끄세요.\n3. API 키 화면에서 새 시크릿 키를 만들고 바로 복사해요. 키는 이때 한 번만 보여요.\n4. API 연결의 'API 키 붙여 넣기' 칸에 넣고 '연결 확인하고 저장'을 눌러요.\n키는 비밀번호와 같으니 다른 사람에게 보내지 마세요." },
  { id: "quota", q: "잔액이 없다고 나와요", keys: ["잔액", "충전", "한도", "결제", "카드", "quota", "billing", "요금", "비용", "얼마", "돈"], links: ["openaiBilling", "connect"],
    a: "OpenAI 충전 잔액이 바닥났거나 이번 달 사용 한도에 닿은 거예요. 충전 화면에서 충전하거나 Limits에서 월 한도를 올린 뒤 다시 눌러 주세요.\n선불카드는 안 되고, 해외 결제가 되는 신용카드나 체크카드여야 해요. AI 요금은 내 OpenAI 계정에서만 나가요." },
  { id: "verify", q: "본인 인증이 필요하다고 나와요", keys: ["본인", "인증", "verify", "신분증"], links: ["openaiVerify"],
    a: "OpenAI가 사진 기능에 본인 인증을 요구하는 계정이 있어요. 인증 화면에서 Verify Organization을 누르고 실물 신분증을 촬영하세요. 캡처나 모바일 신분증은 안 돼요." },
  { id: "code", q: "시크릿 코드는 어디에 넣어요?", keys: ["시크릿", "코드", "초대", "수강생", "기간", "만료", "끝났"], links: ["mypage"],
    a: "마이페이지의 '시크릿 코드 넣기' 칸에 받은 코드를 한 번만 넣으면 돼요. 수강생 코드를 넣으면 기간 제한 없이 쓸 수 있어요. 코드가 맞지 않거나 기간이 끝났다고 나오면 운영자에게 새 코드를 받아 주세요." },
  { id: "photo", q: "사진은 어떻게 만들어요?", keys: ["사진", "이미지", "게시물"], links: ["photo", "photoHot"],
    a: "인스타그램 게시물 오른쪽 위 ⋯ 이나 종이비행기에서 '링크 복사'를 누르고, 사진 만들기 칸에 붙여 넣은 다음 '새로 만들기'를 눌러요. 주소로 안 되면 칸 아래 '사진을 직접 올려서 만들기'를 누르세요. 뭘 만들지 모르겠으면 인기 게시물에서 골라도 돼요." },
  { id: "video", q: "영상은 어떻게 만들어요?", keys: ["영상", "릴스", "쇼츠", "각색"], links: ["video", "videoHot"],
    a: "영상 만들기에 인스타그램 영상 주소를 붙여 넣고 '각색하기'를 눌러요. 같은 제품 영상을 찾아서 대본, 자막, AI 목소리까지 넣어 드려요. 원본 영상을 그대로 쓰고 싶으면 '원본 영상 그대로 각색하기'를 누르세요.\n만드는 동안 탭을 닫지 말고 컴퓨터가 잠들지 않게 해 주세요." },
  { id: "nosource", q: "같은 제품 영상을 못 찾아요", keys: ["못 찾", "소스", "검색어", "틱톡", "도우인", "샤오홍슈", "도우미"], links: ["video", "helper"],
    a: "'소스 직접 고르기'에서 검색어를 바꾸거나 영상을 직접 올려 보세요. 도우인과 샤오홍슈에서도 찾고 싶으면 컴퓨터에 돈작가 도우미를 깔고 한 번 로그인한 뒤, 영상 만들기 설정에서 '도우인·샤오홍슈에서도 찾기'를 켜면 돼요." },
  { id: "videofail", q: "영상 만들다가 멈췄어요", keys: ["멈", "안 돼", "안돼", "실패", "오류", "에러", "느려", "오래"], links: ["video", "connect"],
    a: "먼저 이 순서로 확인해 보세요.\n1. 만드는 동안 이 탭을 켜 두었는지\n2. 공개 계정의 영상이고 90초 이하인지\n3. API 연결이 '연결됨'이고 OpenAI 잔액이 있는지\n원본 글자를 지우다 멈추면 영상 만들기 설정에서 '원본 글자·자막·워터마크 자동으로 지우기'를 끄고 다시 해 보세요. 화면에 나온 문구를 저에게 그대로 적어 주셔도 돼요." },
  { id: "voice", q: "목소리를 바꾸고 싶어요", keys: ["목소리", "음성", "성우", "tts", "소리"], links: ["voices"],
    a: "목소리 선택에서 여성과 남성 목소리를 들어 보고 '이 목소리 쓰기'를 누르세요. 다음 영상부터 그 목소리로 만들어져요. 목소리 만들기가 안 되면 1~2분 뒤 다시 눌러 보세요.\n원본이 말 없이 소리와 자막만 있는 영상이면 AI 목소리 대신 원본 소리를 살리고 자막만 넣어요. 결과 화면의 'AI 목소리로 다시 만들기'로 바꿀 수 있고, 영상 만들기 설정에서 끌 수도 있어요." },
  { id: "persona", q: "페르소나가 뭐예요?", keys: ["페르소나", "대본", "말투"], links: ["personas", "video"],
    a: "대본을 어떤 짜임과 말투로 쓸지 정하는 거예요. 하나를 고르면 그 페르소나로 영상을 만들고, 고르지 않으면 AI가 장면에 맞는 걸 알아서 골라요. '복사해서 수정'을 누르면 내 말투로 바꿀 수 있어요." },
  { id: "template", q: "글꼴이나 자막 모양을 바꾸고 싶어요", keys: ["글꼴", "폰트", "자막", "템플릿", "디자인", "색", "워터마크"], links: ["photoTemplates", "videoTemplates"],
    a: "디자인 템플릿에서 바꿀 수 있어요. 사진과 영상 템플릿이 따로 있으니 만들려는 쪽을 골라 주세요. 기본 템플릿은 복제한 다음 수정하면 돼요." },
  { id: "caption", q: "캡션이랑 고정 댓글은 어디 있어요?", keys: ["캡션", "고정", "댓글", "해시태그"], links: ["video", "photo"],
    a: "영상이나 사진이 완성되면 결과 화면에 캡션, 고정 댓글, 자동 DM 메시지가 같이 나와요. 옆의 '복사'를 눌러 인스타그램에 붙여 넣으세요. 고정 댓글의 0은 내 프로필 링크에 있는 상품 번호로 바꾸면 돼요." },
  { id: "dm", q: "자동 DM은 어떻게 켜요?", keys: ["dm", "디엠", "자동", "메시지"], links: ["autodm", "connect"],
    a: "1. 인스타그램 계정을 프로페셔널 계정으로 바꿔요. 무료예요.\n2. 인스타그램 앱 설정의 '메시지 및 스토리 답장'에서 연결된 도구의 '메시지 액세스 허용'을 켜요.\n3. 자동 DM에서 인스타그램을 연결하고 '새 자동 DM 만들기'를 눌러요.\n보낼 글과 링크를 적고 '저장하고 켜기'를 누르면 끝이에요. 전에 쓴 것은 '복사해서 새로 만들기'로 다시 쓸 수 있어요." },
  { id: "bio", q: "내 페이지에 쿠팡 상품을 넣고 싶어요", keys: ["쿠팡", "상품", "내 페이지", "프로필", "링크", "파트너스"], links: ["bio"],
    a: "내 페이지에서 상품을 더하고 쿠팡 파트너스 링크를 붙여 넣어요. 사진과 이름은 이렇게 넣으면 돼요.\n1. '쿠팡 상품 열기'를 눌러요.\n2. 쿠팡 화면의 빈 곳을 한 번 누르고 전체 선택(⌘+A, 윈도우는 Ctrl+A), 복사(⌘+C, Ctrl+C)를 해요.\n3. 내 페이지로 돌아와 붙여 넣기(⌘+V, Ctrl+V)를 하면 끝이에요.\n폰에서는 상품 화면을 캡처해서 '내 폰에서 고르기'로 넣어 주세요." },
];

const flat = (s: string) => s.toLowerCase().replace(/[\s?!.,~'"]/g, "");
const grams = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));

/** 질문과 가장 가까운 안내들 (키 없이도 답할 수 있게). 관련 없으면 빈 배열 */
export function searchFaq(text: string, n = 3): Faq[] {
  const t = flat(text);
  const g = grams(t);
  return FAQS.map((f) => {
    const hit = f.keys.filter((k) => t.includes(flat(k)));
    const q = grams(flat(f.q));
    const same = [...q].filter((x) => g.has(x)).length / Math.max(1, q.size);
    return { f, s: hit.reduce((a, k) => a + 1 + flat(k).length * 0.25, 0) + same * 4 };
  })
    .filter((x) => x.s >= 1.4)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.f);
}

/** 화면마다 먼저 보여 줄 질문 */
export function suggestFor(path: string): Faq[] {
  const ids = path.startsWith("/video/voices") ? ["voice", "video", "videofail"]
    : path.startsWith("/video/personas") ? ["persona", "video", "voice"]
    : path.startsWith("/video") ? ["video", "nosource", "videofail", "voice"]
    : path.startsWith("/autodm") ? ["dm", "caption", "key"]
    : path.startsWith("/bio") ? ["bio", "caption", "dm"]
    : path.startsWith("/connect") ? ["key", "quota", "verify"]
    : path.startsWith("/mypage") ? ["code", "start", "key"]
    : path.includes("templates") ? ["template", "photo", "video"]
    : ["start", "key", "photo", "video"];
  return ids.map((id) => FAQS.find((f) => f.id === id)!);
}
