/**
 * 영상(릴스) 카테고리 — 사진 쪽 인기 게시물과 같은 카테고리, 같은 규칙(lib/hot-category.ts 캡션 단어 규칙)을 쓴다.
 * 영상은 캡션만으로 모자라서 '영상을 보고' 읽은 것도 같이 넣는다 (전부 이 맥 안에서, AI 키·인터넷 없이):
 *   1) 캡션 + 썸네일 속 글자(맥 기본 글자 인식, ocr.swift) → 사진과 같은 단어 규칙
 *   2) 그래도 못 정하면 수집처(타임투)가 붙인 분류
 *   3) 그래도 못 정하면 썸네일 장면 이름(맥 기본 장면 인식: food, clothing …)
 */
import { categorize } from "../../lib/hot-category.ts";

// 타임투 분류 → 사진 쪽 카테고리
const SOURCE_MAP = [
  [/식품|음식|요리|레시피|반찬|밀키트/, "food"],
  [/간식|디저트|음료|커피|과자/, "snack"],
  [/다이어트|건강|헬스|영양/, "diet"],
  [/육아|아기|유아|키즈|출산/, "kids"],
  [/패션|의류|신발|가방|잡화|액세서리/, "fashion"],
  [/뷰티|화장|스킨|헤어|미용|향수/, "beauty"],
  [/할인|특가|이벤트|핫딜/, "deal"],
  [/주방|생활|살림|수납|정리|청소|세탁|욕실|가전|디지털|인테리어|가구|홈|침구|반려|캠핑|차량|자동차/, "living"],
];
// 맥 장면 인식 이름 → 카테고리 (많이 나오는 것만)
const LABEL_MAP = [
  [/^(dessert|cake|cookie|candy|chocolate|ice_cream|beverage|drink|coffee|tea|juice|pastry|bread|donut)/, "snack"],
  [/^(food|meal|dish|meat|seafood|vegetable|fruit|soup|noodle|rice|salad|sandwich|pizza|kimchi|sushi|cooking|bbq)/, "food"],
  [/^(baby|child|toddler|infant|toy|stroller|crib)/, "kids"],
  [/^(clothing|shirt|dress|jacket|coat|jeans|pants|shoes|sneaker|footwear|handbag|bag|hat|sock|apparel)/, "fashion"],
  [/^(cosmetics|lipstick|makeup|nail|hair|perfume|skincare|lotion)/, "beauty"],
  [/^(interior_room|kitchen|bathroom|bedroom|living_room|furniture|cabinet|shelf|bookshelf|appliance|sink|towel|laundry|storage|tableware|utensil|cookware|pot|pan)/, "living"],
];

/** @returns {"food"|"diet"|"snack"|"kids"|"fashion"|"beauty"|"living"|"deal"|"etc"} */
export function classifyReel({ caption, ocr, labels, category }) {
  const byText = categorize(`${caption || ""} ${ocr || ""}`);
  if (byText !== "etc") return byText;
  for (const [re, k] of SOURCE_MAP) if (re.test(category || "")) return k;
  for (const l of labels || []) for (const [re, k] of LABEL_MAP) if (re.test(l)) return k;
  return "etc";
}
