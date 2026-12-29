import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./design-v2.css";
import "./motion.css";
import "./phone.css";
import { DESIGN } from "@/lib/design";
import { jua, logoFont, pretendard, pretendardUi } from "@/lib/fonts";
import Brand from "@/components/Brand";
import ThemeToggle from "@/components/ThemeToggle";
import SiteNav from "@/components/SiteNav";
import AccountButton from "@/components/AccountButton";
import ClickFx from "@/components/ClickFx";
import DonBot from "@/components/bot/DonBot";
import { isMockMode } from "@/lib/openai";
import { AUTH_ENABLED } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "돈작가 스튜디오",
  description: "인스타그램 사진 게시물을 새 사진·새 글로 다시 만들어 드려요",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1117" },
  ],
};

// 화면이 그려지기 전에 저장해 둔 테마를 입혀 깜빡임을 막는다
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" data-design={DESIGN} className={`${pretendard.variable} ${pretendardUi.variable} ${jua.variable} ${logoFont.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Brand />
            <div className="header-right">
              <DonBot demo={!AUTH_ENABLED && isMockMode()} />
              <AccountButton />
              <ThemeToggle />
            </div>
          </div>
          <div className="site-header-tabs">
            <SiteNav />
          </div>
        </header>
        {children}
        {DESIGN === "v2" && <ClickFx />}
      </body>
    </html>
  );
}
