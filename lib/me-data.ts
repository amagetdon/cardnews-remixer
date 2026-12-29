/**
 * 계정 저장 칸(user_data.templates) 하나에 사진 템플릿 목록과 영상 템플릿 묶음을 같이 넣고 뺀다.
 * 영상 묶음은 배열 끝에 { __video: {...} } 로 들어가고, 화면에는 늘 따로 나눠서 준다.
 */
type Row = Record<string, unknown>;
const isVideo = (x: unknown): x is { __video: Row } => !!x && typeof x === "object" && "__video" in x;

export function splitTemplates(list: unknown): { templates: unknown[]; video: Row | null } {
  const l = Array.isArray(list) ? list : [];
  return { templates: l.filter((x) => !isVideo(x)), video: l.find(isVideo)?.__video ?? null };
}
export function joinTemplates(templates: unknown[], video: Row | null): unknown[] {
  const l = templates.filter((x) => !isVideo(x));
  return video ? [...l, { __video: video }] : l;
}
export function okVideo(v: unknown): v is Row {
  const x = v as Row | null;
  return !!x && typeof x === "object" && !Array.isArray(x) && Array.isArray(x.templates) && x.templates.length <= 200 && Array.isArray(x.favs) && typeof x.at === "number";
}
