import fs from "node:fs";
import path from "node:path";
import { currentVersion, type ReleaseEntry } from "./releases";
import { compareSemver, isPrerelease } from "./semver";

// 电脑版测试版的更新说明（data/releases-beta.json，新到旧）。
//
// 由 scripts/sync_release_notes.py 在同步预发布时写入，转正或撤回时删除。文件可能不存在
// （从没发过测试版，或线上还没同步过），所以用 fs 容错读取，而不是 import——import
// 一个不存在的 JSON 会让构建直接失败。只在构建期读。
//
// 只收比当前正式版新的：同步脚本已经保证，这里再挡一次，免得残留条目排到正式版上面。

function load(): ReleaseEntry[] {
  const file = path.join(process.cwd(), "data", "releases-beta.json");
  if (!fs.existsSync(file)) return [];
  try {
    const data: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (e): e is ReleaseEntry =>
          typeof e?.version === "string" &&
          Array.isArray(e.notes) &&
          isPrerelease(e.version) &&
          compareSemver(e.version, currentVersion) > 0,
      )
      .sort((a, b) => compareSemver(b.version, a.version));
  } catch {
    return [];
  }
}

export const betaReleases: ReleaseEntry[] = load();
