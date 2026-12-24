import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // '내 페이지' 공개 주소: /@아이디 → /p/아이디 (폴더 이름에 @를 못 써서 주소만 바꿔 보여 준다)
  async rewrites() {
    return [{ source: "/@:handle", destination: "/p/:handle" }];
  },
  // 공유 카드 그림에 쓰는 한글 글꼴 파일을 배포에 같이 싣는다
  outputFileTracingIncludes: {
    "/api/bio/og/[handle]": ["./node_modules/pretendard/dist/public/static/Pretendard-Bold.otf"],
  },
};

export default nextConfig;
