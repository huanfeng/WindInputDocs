// 安卓版自己的版本号判定（与电脑版 releases.ts 的 isUnreleased 对应）。
//
// 文档里 `<Since v="0.5.4" p="android" />` 标的是安卓版本。判据取 data/releases-android.json
// 里最新的一条（预发布也算：预览期的用户装的就是它）：标的版本号高于它即未发布。
// 比较只看 主.次.补丁，预发布段忽略——功能写在 0.5.4 里，0.5.4-beta.1 起用户就能装到。
import androidData from "../../data/releases-android.json";
import { compareSemver } from "./semver";

const core = (v: string) => v.split("+")[0].split("-")[0];

/** 已发布的安卓最新版本（含预发布），没有数据时为 null。 */
export const androidCurrentVersion: string | null =
  (androidData as Array<{ version?: string }>)[0]?.version ?? null;

export function isUnreleasedAndroid(version: string): boolean {
  if (!androidCurrentVersion) return true;
  return compareSemver(core(version), core(androidCurrentVersion)) > 0;
}
