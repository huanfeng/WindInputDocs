import fs from "node:fs";
import path from "node:path";

// 安卓版的更新记录。数据源是 data/releases-android.json，由 scripts/sync_android_release.py
// 从 WindInputAndroid 的 GitHub Release 组装（预发布也收）。下载元数据（latest-android.json）
// 由 lib/downloads.ts 读。只在构建期读，故直接用 fs。

export interface AndroidChangelogEntry {
  version: string;
  date?: string;
  channel?: "preview" | "stable";
  /** 标题行保留 `## ` 前缀，同电脑版 releases.json */
  notes: string[];
}

/** 安卓版的更新记录（data/releases-android.json，新到旧）。文件缺失或坏了返回空。 */
export function androidChangelog(): AndroidChangelogEntry[] {
  const file = path.join(process.cwd(), "data", "releases-android.json");
  if (!fs.existsSync(file)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(data)
      ? data.filter((e): e is AndroidChangelogEntry => !!e?.version)
      : [];
  } catch {
    return [];
  }
}
