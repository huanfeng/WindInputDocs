import type { Metadata } from "next";
import { LegacyRedirect } from "@/components/legacy-redirect";

// 旧地址：新功能页已并入 /changelog 各版本的「新功能指南」页签。
export const metadata: Metadata = {
  title: "更新日志",
  robots: { index: false },
};

export default function WhatsNewRedirect() {
  return (
    <LegacyRedirect to="/changelog?tab=guide" title="更新日志的新功能指南" />
  );
}
