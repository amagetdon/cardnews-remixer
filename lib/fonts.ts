import localFont from "next/font/local";
import { Black_Han_Sans } from "next/font/google";

export const pretendard = localFont({
  src: "../app/fonts/PretendardVariable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-pretendard",
});

/**
 * 화면(버튼·메뉴)용 Pretendard — 같은 파일인데 글자를 아주 조금 아래에 그린다.
 * 원래 값으로는 버튼 글자가 위로 1~1.5px 떠 보였다 (특히 브라우저를 80%로 줄여 볼 때). 카드뉴스 그림에는 쓰지 않는다.
 */
export const pretendardUi = localFont({
  src: "../app/fonts/PretendardVariable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-ui",
  declarations: [
    { prop: "ascent-override", value: "97.5%" },
    { prop: "descent-override", value: "22%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});

// 카드뉴스 제목·본문용 둥근 굵은 고딕 (Jua, SIL OFL 1.1 — app/fonts/Jua-OFL.txt)
export const jua = localFont({
  src: "../app/fonts/Jua-Regular.woff2",
  display: "block",
  variable: "--font-jua",
});

// 로고 '돈작가'용 아주 굵고 각진 고딕 (Black Han Sans, SIL OFL 1.1)
export const logoFont = Black_Han_Sans({
  weight: "400",
  subsets: ["latin"],
  display: "block",
  variable: "--font-logo",
});
