// semver 比较（含预发布段）。releases.ts 的 minorOf / version_key 只管正式版排序，
// 比不了 `0.136.0-beta.10` 与 `0.136.0-beta.2`，故单独放这里。
// 语义与主仓 scripts/merge_update_manifest.py 的 semver_key 一致：
// 预发布段按 `.` 分，纯数字段按数值比；正式版大于同号预发布；`+build` 忽略。
// 刻意不 import 任何东西，scripts/tests/semver.test.mjs 直接用 node 跑它。

export function isPrerelease(version: string): boolean {
  return version.split("+")[0].includes("-");
}

/** a < b 返回负数，相等 0，a > b 正数。 */
export function compareSemver(a: string, b: string): number {
  const [coreA, preA] = split(a);
  const [coreB, preB] = split(b);
  for (let i = 0; i < Math.max(coreA.length, coreB.length); i++) {
    const d = (coreA[i] ?? 0) - (coreB[i] ?? 0);
    if (d !== 0) return d;
  }
  if (preA.length === 0 || preB.length === 0) {
    // 正式版大于同号预发布
    return preA.length === 0 ? (preB.length === 0 ? 0 : 1) : -1;
  }
  for (let i = 0; i < Math.max(preA.length, preB.length); i++) {
    const x = preA[i];
    const y = preB[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d;
    } else if (xn !== yn) {
      return xn ? -1 : 1; // 数字段小于字母段
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

function split(version: string): [number[], string[]] {
  const [core, ...rest] = version.split("+")[0].split("-");
  const pre = rest.join("-");
  return [core.split(".").map(Number), pre ? pre.split(".") : []];
}
