import type { Metadata } from "next";
import { LegacyRedirect } from "@/components/legacy-redirect";

// 旧地址：Android 版更新记录已并入 /changelog 的平台页签。
export const metadata: Metadata = {
  title: "更新日志",
  robots: { index: false },
};

export default function AndroidChangelogRedirect() {
  return <LegacyRedirect to="/changelog?platform=android" title="更新日志" />;
}
