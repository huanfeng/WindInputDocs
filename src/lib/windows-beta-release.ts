import fs from "node:fs";
import path from "node:path";
import { compareSemver, isPrerelease } from "./semver";

// Windows 测试版（beta）的下载元数据，数据源是 data/latest.json 的 `beta` 子对象
// （由 scripts/sync_release_notes.py 写入；顶层始终是最新正式版）。
// 只在构建期读。没有 beta、版本不带预发布后缀、或不大于正式版（残留的已转正 beta）、
// 缺 x64 直链时返回 null，下载页不渲染测试版区块。

export interface WindowsBetaRelease {
  version: string;
  exeUrl: string;
  size: number;
  arm64?: { url: string; size: number };
  releaseNotesUrl?: string;
}

export function windowsBetaRelease(): WindowsBetaRelease | null {
  const file = path.join(process.cwd(), "data", "latest.json");
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
    version?: string;
    beta?: {
      version?: string;
      exeUrl?: string;
      size?: number;
      exes?: { arm64?: { url?: string; size?: number } };
      releaseNotesUrl?: string;
    };
  };
  const b = data.beta;
  if (!b?.version || !b.exeUrl || !data.version) return null;
  if (!isPrerelease(b.version)) return null;
  if (compareSemver(b.version, data.version) <= 0) return null;
  const arm64 = b.exes?.arm64;
  return {
    version: b.version,
    exeUrl: b.exeUrl,
    size: b.size ?? 0,
    arm64: arm64?.url ? { url: arm64.url, size: arm64.size ?? 0 } : undefined,
    releaseNotesUrl: b.releaseNotesUrl,
  };
}
