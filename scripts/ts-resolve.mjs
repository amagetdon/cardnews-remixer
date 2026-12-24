// 테스트용 — 확장자 없는 상대 경로 import 를 .ts 로 (Node 가 .ts 를 바로 읽지만 확장자는 안 붙여 준다)
import { registerHooks } from "node:module";
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith(".") && !/\.[cm]?[jt]s$/.test(spec)) return next(spec + ".ts", ctx);
      throw e;
    }
  },
});
