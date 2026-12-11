import fs from "node:fs";
import path from "node:path";
import { androidChangelog } from "./android-release";
import { betaReleases } from "./beta-releases";
import { releases, setupDownloadUrl } from "./releases";
import { compareSemver, isPrerelease } from "./semver";
import { releasesUrl } from "./shared";

// 下载页的数据模型：四个平台 × 正式版 / 测试版。
//
// 数据源是 data/latest*.json（顶层 = 最新正式版，`beta` 子对象 = 更新的测试版），由
// scripts/sync_release_notes.py 与 sync_android_release.py 写入。**不按版本号拼文件名**：
// 某平台某版本没发包时，拼出来的直链恒 404，这里只认清单里真有的地址。
//
// 只在构建期读（下载页是静态导出的服务端组件），故直接用 fs。结果是纯数据，可以原样
// 传给客户端组件。

export type PlatformId = "windows" | "macos" | "linux" | "android";
export const PLATFORM_IDS: PlatformId[] = [
  "windows",
  "macos",
  "linux",
  "android",
];

export interface DownloadFile {
  /** 主标签，如「安装版 x64」 */
  label: string;
  /** 次要说明，如适用的发行版 */
  hint?: string;
  url: string;
  /** 文件名（展示与 title 用） */
  name: string;
  /** 字节数；未知为 0 */
  size: number;
  sha256?: string;
  /** 站外链接（GitHub Releases 页、网盘分享页），不是安装包直链 */
  external?: boolean;
  /** 站外链接指向夸克网盘（按钮文案与图标不同） */
  netdisk?: boolean;
}

export interface DownloadChannel {
  version: string;
  /** YYYY-MM-DD */
  date?: string;
  files: DownloadFile[];
  /** 本版更新内容：站内更新日志页，或数据里没有时退回发布说明原文 */
  notesHref: string;
}

export interface PlatformDownloads {
  id: PlatformId;
  name: string;
  /** 最低系统要求，一行 */
  requirement: string;
  stable: DownloadChannel | null;
  beta: DownloadChannel | null;
}

interface PkgEntry {
  url?: string;
  sha256?: string;
  size?: number;
}

interface Manifest extends PkgEntry {
  version?: string;
  /** 安卓清单才有：preview 表示按测试版发布（含 0.5.x 这类不带后缀的预览版） */
  channel?: "preview" | "stable";
  tag?: string;
  exeUrl?: string;
  pkgUrl?: string;
  apkUrl?: string;
  exes?: { arm64?: PkgEntry };
  debs?: { amd64?: PkgEntry; arm64?: PkgEntry };
  rpms?: { x86_64?: PkgEntry; aarch64?: PkgEntry };
  releaseNotesUrl?: string;
  publishedAt?: string;
  minSdk?: number;
  abi?: string;
  beta?: Manifest;
}

function readManifest(name: string): Manifest | null {
  const file = path.join(process.cwd(), "data", name);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as Manifest;
  } catch {
    return null;
  }
}

/** 清单里的 beta 只有「带预发布后缀、且比顶层正式版新」才算数，残留的已转正 beta 不给入口。 */
function validBeta(m: Manifest | null): Manifest | null {
  const b = m?.beta;
  if (!b?.version || !m?.version) return null;
  if (!isPrerelease(b.version)) return null;
  if (compareSemver(b.version, m.version) <= 0) return null;
  return b;
}

function fileName(url: string): string {
  return url.slice(url.lastIndexOf("/") + 1);
}

function file(
  label: string,
  entry: PkgEntry | undefined,
  hint?: string,
): DownloadFile | null {
  if (!entry?.url) return null;
  return {
    label,
    hint,
    url: entry.url,
    name: fileName(entry.url),
    size: entry.size ?? 0,
    sha256: entry.sha256 || undefined,
  };
}

function dateOf(m: Manifest): string | undefined {
  return m.publishedAt ? m.publishedAt.slice(0, 10) : undefined;
}

const desktopVersions = new Set([
  ...releases.map((r) => r.version),
  ...betaReleases.map((r) => r.version),
]);
const androidVersions = new Set(androidChangelog().map((r) => r.version));

function desktopNotesHref(m: Manifest): string {
  const v = m.version ?? "";
  if (desktopVersions.has(v)) return `/changelog?v=${v}`;
  return m.releaseNotesUrl ?? `${releasesUrl}/tag/v${v}`;
}

function compact<T>(items: (T | null)[]): T[] {
  return items.filter((x): x is T => x !== null);
}

function windowsChannel(m: Manifest): DownloadChannel | null {
  const v = m.version;
  if (!v || !m.exeUrl) return null;
  return {
    version: v,
    date: dateOf(m),
    notesHref: desktopNotesHref(m),
    files: compact([
      file("安装版", { url: m.exeUrl, sha256: m.sha256, size: m.size }, "x64"),
      file("安装版", m.exes?.arm64, "ARM64"),
      // 便携版 zip 只发在 GitHub Releases，清单里没有它的直链与校验值，给发布页入口。
      {
        label: "便携版",
        hint: "x64 / ARM64 · .zip",
        url: `${releasesUrl}/tag/${m.tag ?? `v${v}`}`,
        name: "GitHub Releases",
        size: 0,
        external: true,
      },
    ]),
  };
}

function macChannel(m: Manifest): DownloadChannel | null {
  if (!m.version || !m.pkgUrl) return null;
  return {
    version: m.version,
    date: dateOf(m),
    notesHref: desktopNotesHref(m),
    files: compact([
      file(
        "安装包",
        { url: m.pkgUrl, sha256: m.sha256, size: m.size },
        "Apple 芯片 / Intel 通用",
      ),
    ]),
  };
}

function linuxChannel(m: Manifest): DownloadChannel | null {
  // 两个架构的 deb 缺一个就当没有（同步脚本也是这么写的），rpm 同理。
  if (!m.version || !m.debs?.amd64?.url || !m.debs?.arm64?.url) return null;
  const rpm = m.rpms?.x86_64?.url && m.rpms?.aarch64?.url;
  return {
    version: m.version,
    date: dateOf(m),
    notesHref: desktopNotesHref(m),
    files: compact([
      file(".deb x64", m.debs.amd64, "Ubuntu / Debian / Deepin"),
      file(".deb ARM64", m.debs.arm64, "Ubuntu / Debian / Deepin"),
      rpm
        ? file(".rpm x64", m.rpms?.x86_64, "Fedora / openSUSE，实验性")
        : null,
      rpm
        ? file(".rpm ARM64", m.rpms?.aarch64, "Fedora / openSUSE，实验性")
        : null,
    ]),
  };
}

function androidChannel(m: Manifest): DownloadChannel | null {
  if (!m.version || !m.apkUrl) return null;
  const v = m.version;
  return {
    version: v,
    date: dateOf(m),
    notesHref: androidVersions.has(v)
      ? `/changelog?platform=android&v=${v}`
      : (m.releaseNotesUrl ?? ""),
    files: compact([
      file(
        "APK",
        { url: m.apkUrl, sha256: m.sha256, size: m.size },
        m.abi ?? "arm64-v8a",
      ),
    ]),
  };
}

// 夸克网盘里每个版本目录的分享链接：{ 平台: { 版本号: 分享地址 } }。由归档同步任务
// （windinput-archive-sync）上传完一个版本后创建分享并写回本仓；网盘同步晚于发布，
// 刚发版时没有该版本的条目，就不出这一行。
type NetdiskLinks = Partial<Record<PlatformId, Record<string, string>>>;

function readNetdiskLinks(): NetdiskLinks {
  const file = path.join(process.cwd(), "data", "quark-links.json");
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as NetdiskLinks;
  } catch {
    return {};
  }
}

const netdiskLinks = readNetdiskLinks();

const androidReleasesUrl =
  "https://github.com/huanfeng/WindInputAndroid/releases";

/** 每个版本最后一行：该版本的 GitHub Release 页（全部文件与 .sha256）。 */
function withGithub(
  id: PlatformId,
  m: Manifest,
  c: DownloadChannel | null,
): DownloadChannel | null {
  if (!c) return c;
  const tag = m.tag ?? `v${c.version}`;
  const base = id === "android" ? androidReleasesUrl : releasesUrl;
  const row: DownloadFile = {
    label: "GitHub Releases",
    hint: "本版发布页，全部文件与 .sha256 校验",
    url: `${base}/tag/${tag}`,
    name: "GitHub Releases",
    size: 0,
    external: true,
  };
  return { ...c, files: [...c.files, row] };
}

/** 网盘那一行排在直链之后、站外发布页（GitHub）之前。 */
function withNetdisk(
  id: PlatformId,
  c: DownloadChannel | null,
): DownloadChannel | null {
  const url = c && netdiskLinks[id]?.[c.version];
  if (!c || !url?.startsWith("https://pan.quark.cn/")) return c;
  const row: DownloadFile = {
    label: "夸克网盘",
    hint: "本版全部安装包，直连较慢时使用",
    url,
    name: "夸克网盘",
    size: 0,
    external: true,
    netdisk: true,
  };
  const at = c.files.findIndex((f) => f.external);
  const files = [...c.files];
  files.splice(at < 0 ? files.length : at, 0, row);
  return { ...c, files };
}

function build(
  id: PlatformId,
  manifest: string,
  channel: (m: Manifest) => DownloadChannel | null,
): { stable: DownloadChannel | null; beta: DownloadChannel | null } {
  const m = readManifest(manifest);
  if (!m) return { stable: null, beta: null };
  // 顶层本身就是预览版（安卓还没有正式版）：不当正式版展示，归到测试版；有更新的 beta 就用它
  const full = (x: Manifest) => withNetdisk(id, withGithub(id, x, channel(x)));
  if (m.channel === "preview") {
    return { stable: null, beta: full(m.beta ?? m) };
  }
  const b = validBeta(m);
  return { stable: full(m), beta: b ? full(b) : null };
}

/** 四个平台的下载数据。某平台两个通道都没有时仍会列出（stable 为 null），由页面决定怎么显示。 */
export function platformDownloads(): PlatformDownloads[] {
  const win = build("windows", "latest.json", windowsChannel);
  // latest.json 缺失时（本地新检出、数据未同步）退回按版本号拼的直链，至少给一个入口。
  if (!win.stable && releases[0]) {
    win.stable = {
      version: releases[0].version,
      date: releases[0].date,
      notesHref: `/changelog?v=${releases[0].version}`,
      files: [
        {
          label: "安装版",
          hint: "x64",
          url: setupDownloadUrl,
          name: fileName(setupDownloadUrl),
          size: 0,
        },
      ],
    };
  }
  return [
    {
      id: "windows",
      name: "Windows",
      requirement: "Windows 10 / 11",
      ...win,
    },
    {
      id: "macos",
      name: "macOS",
      requirement: "macOS 12 及以上",
      ...build("macos", "latest-mac.json", macChannel),
    },
    {
      id: "linux",
      name: "Linux",
      requirement: "Ubuntu 22.04+ / Deepin 25 · Fcitx5",
      ...build("linux", "latest-linux.json", linuxChannel),
    },
    {
      id: "android",
      name: "Android",
      requirement: "Android 8.0 及以上 · 64 位",
      ...build("android", "latest-android.json", androidChannel),
    },
  ];
}
