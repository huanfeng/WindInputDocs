// 更新日志页 panels 的键：服务端（页面）与客户端（版本浏览组件）共用。
// 不放进 "use client" 的组件模块——那里导出的函数在服务端只是个抛错的存根。
export type ChangelogPlatform = "desktop" | "android";

export function panelKey(platform: ChangelogPlatform, version: string) {
  return `${platform}:${version}`;
}
