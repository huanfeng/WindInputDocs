import fs from "node:fs";
import path from "node:path";

// Windows ARM64 安装包的下载元数据。
//
// 数据源是 data/latest.json 的 `exes.arm64`，由 scripts/sync_release_notes.py 从 GitHub Release
// 组装——ARM64 包缺失时不写这一项。与 x64 不同，这里**不按版本号拼文件名**：没有 ARM64 包的
// 版本按版本号拼出的直链恒 404。没有该项（或与当前版本对不上）就返回 null，下载页不给入口。
//
// 只在构建期读（下载页是静态导出的服务端组件），故直接用 fs。

export interface WindowsArm64Release {
  url: string;
  sha256: string;
  size: number;
}

export function windowsArm64Release(
  currentVersion: string,
): WindowsArm64Release | null {
  const file = path.join(process.cwd(), "data", "latest.json");
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
    version?: string;
    exes?: { arm64?: Partial<WindowsArm64Release> };
  };
  const arm64 = data.exes?.arm64;
  if (data.version !== currentVersion || !arm64?.url) return null;
  return arm64 as WindowsArm64Release;
}

/** 下载地址里的文件名（展示用）。 */
export function arm64FileName(release: WindowsArm64Release): string {
  return release.url.slice(release.url.lastIndexOf("/") + 1);
}
