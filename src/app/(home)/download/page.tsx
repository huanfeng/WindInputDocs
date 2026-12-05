import {
  Apple,
  Cloud,
  HardDrive,
  type LucideIcon,
  Package,
  Smartphone,
  Terminal,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DownloadStats } from "@/components/download-stats";
import { ReleaseNotes } from "@/components/release-notes";
import { TipTicker } from "@/components/tip-ticker";
import { androidPublic } from "@/lib/android-gate";
import { androidRelease } from "@/lib/android-release";
import { type LinuxRelease, linuxRelease } from "@/lib/linux-release";
import {
  currentVersion,
  macDownloadUrl,
  macFileName,
  minorOf,
  type ReleaseEntry,
  releases,
  setupDownloadUrl,
  setupFileName,
} from "@/lib/releases";
import { quarkPanUrl, releasesUrl } from "@/lib/shared";
import {
  arm64FileName,
  windowsArm64Release,
} from "@/lib/windows-arm64-release";
import { windowsBetaRelease } from "@/lib/windows-beta-release";

// 下载页顶部展示最新版本的更新说明——数据源与直链同为 releases[0]，
// 不会与 /changelog 漂移。notes 可能为空（同步脚本只写了版本号）。
const latest = releases[0];

// 补丁版（如 0.123.1）只修正问题，不会重复列出上一个 minor 版本（0.123.0）带来的
// 新功能——若只取 releases[0]，功能更新说明会被补丁版的修复说明整个挤没。这里把
// 与最新版同一 minor 的连续条目一起取出，按新→旧原样展示，谁也不覆盖谁。
// releases 保证新版本在前，故同 minor 的条目必然连续，一旦 minor 变化即可停止。
const latestMinor = minorOf(latest.version);
const latestGroup: ReleaseEntry[] = [];
for (const r of releases) {
  if (minorOf(r.version) !== latestMinor) break;
  latestGroup.push(r);
}
const latestNotesGroup = latestGroup.filter((r) => r.notes.length > 0);
const latestGroupOldest = latestGroup[latestGroup.length - 1];

// 还没发过带 Linux 包的版本时为 null：不给 Linux 入口，也不列 Linux 卡片。
const linux = linuxRelease();

// Windows ARM64 包：latest.json 里没有 exes.arm64（或版本对不上）时为 null，不给入口。
const winArm64 = windowsArm64Release(currentVersion);

// Windows 测试版：data/latest.json 有 beta 且版本带预发布后缀、大于正式版时才有，
// 否则为 null、不渲染区块。直链沿用清单里的地址（dl.windinput.com/<包名>）。
const winBeta = windowsBetaRelease();

// 安卓版：还没镜像过 APK 时为 null，不列卡片。对外开关见 lib/android-gate.ts——
// 没打开时卡片仍会渲染，但挂 data-unreleased，默认被 CSS 藏起来，`?preview=1` 才看得到。
const android = androidRelease();

export const metadata: Metadata = {
  title: "下载",
  description: "下载清风输入法 Windows（x64 / ARM64）/ macOS / Linux 安装包",
};

// 卡片只回答「三种形态有什么区别」，不带任何下载入口——直链统一由页首的两个按钮
// 给出。同一个包若在两处各出现一次，读者会怀疑它们是不是不同的东西。
interface Edition {
  icon: LucideIcon;
  title: string;
  badge?: string;
  points: string[];
}

/** 链接卡片的一行：左边是包类型，右边是各架构的直链。 */
interface LinkGroup {
  label: string;
  hint: string;
  links: { text: string; href: string; size: number }[];
}

function sizeMb(bytes: number): string {
  return `${Math.round(bytes / 1048576)} MB`;
}

function linuxGroups(release: LinuxRelease): LinkGroup[] {
  const groups: LinkGroup[] = [
    {
      label: ".deb",
      hint: "Ubuntu / Debian / Deepin",
      links: [
        {
          text: "x64",
          href: release.debs.amd64.url,
          size: release.debs.amd64.size,
        },
        {
          text: "ARM64",
          href: release.debs.arm64.url,
          size: release.debs.arm64.size,
        },
      ],
    },
  ];
  if (release.rpms) {
    groups.push({
      label: ".rpm",
      hint: "Fedora / openSUSE（实验性）",
      links: [
        {
          text: "x64",
          href: release.rpms.x86_64.url,
          size: release.rpms.x86_64.size,
        },
        {
          text: "ARM64",
          href: release.rpms.aarch64.url,
          size: release.rpms.aarch64.size,
        },
      ],
    });
  }
  return groups;
}

const editions: Edition[] = [
  {
    icon: Package,
    title: "Windows 安装版",
    badge: "推荐",
    points: [
      "双击安装，支持自定义路径",
      ...(winArm64
        ? ["Windows on ARM 设备请下载 ARM64 版，x64 设备请勿使用"]
        : []),
      "自动注册输入法组件，创建开始菜单与卸载入口",
      "用户数据保存在 %APPDATA%\\WindInput\\，升级不丢失",
    ],
  },
  {
    icon: Apple,
    title: "macOS 版",
    badge: "macOS 12+",
    points: [
      "universal 安装包，Apple Silicon / Intel 通用",
      "未做苹果签名：首次运行需在「隐私与安全性」放行，标点配对等需授权「辅助功能」",
      "没有工具栏（改用菜单栏指示器），菜单由系统渲染、不受主题控制",
    ],
  },
  {
    icon: HardDrive,
    title: "便携模式",
    badge: "由安装包释放",
    points: [
      "不单独提供下载包：运行安装包，选择便携解压模式释放到任意目录",
      "由启动器 wind_portable.exe 注册组件与开机启动",
      "用户数据固定在程序目录下的 userdata",
    ],
  },
];

export default function DownloadPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
      <div className="text-center">
        <h1 className="text-4xl font-black tracking-tight">下载清风输入法</h1>
        <p className="mt-3 text-fd-muted-foreground">
          当前版本{" "}
          <code className="rounded bg-fd-muted px-1.5 py-0.5 font-mono text-sm">
            v{currentVersion}
          </code>
          {" · "}Windows 10 / 11（{winArm64 ? "x64 / ARM64" : "64 位"}） · macOS
          12+
          {linux && " · Ubuntu 22.04+ / Deepin 25"}
        </p>
        {/* 两个平台按钮同构：主文字给平台，小字给完整文件名（含版本号）。
            文件名用等宽字体——两侧长度恰好相同，按钮宽度自然对齐，不必钉死宽度。 */}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {winArm64 ? (
            // 有 ARM64 包时外观与其他卡一致（标题 + 灰色说明行）：整卡点击下载 x64
            // （用 stretched link，不嵌套 <a>），说明行里的 ARM64 文字链接浮在其上。
            <div className="relative rounded-2xl border px-6 py-3 transition-colors hover:bg-fd-accent">
              <a
                href={setupDownloadUrl}
                title={setupFileName}
                className="block font-medium after:absolute after:inset-0 after:content-['']"
              >
                下载 Windows 版
              </a>
              <span className="mt-0.5 block font-mono text-xs text-fd-muted-foreground">
                x64 · ARM 设备请选{" "}
                <a
                  href={winArm64.url}
                  title={arm64FileName(winArm64)}
                  className="relative underline underline-offset-2 hover:text-fd-foreground"
                >
                  ARM64 版
                </a>
              </span>
            </div>
          ) : (
            <a
              href={setupDownloadUrl}
              className="rounded-2xl border px-6 py-3 transition-colors hover:bg-fd-accent"
            >
              <span className="block font-medium">下载 Windows 版</span>
              <span className="mt-0.5 block font-mono text-xs text-fd-muted-foreground">
                {setupFileName}
              </span>
            </a>
          )}
          <a
            href={macDownloadUrl}
            className="rounded-2xl border px-6 py-3 transition-colors hover:bg-fd-accent"
          >
            <span className="block font-medium">下载 macOS 版</span>
            <span className="mt-0.5 block font-mono text-xs text-fd-muted-foreground">
              {macFileName}
            </span>
          </a>
          {linux && (
            <a
              href="#linux"
              className="rounded-2xl border px-6 py-3 transition-colors hover:bg-fd-accent"
            >
              <span className="block font-medium">下载 Linux 版</span>
              <span className="mt-0.5 block font-mono text-xs text-fd-muted-foreground">
                deb / rpm · x64 / ARM64 ↓
              </span>
            </a>
          )}
          <a
            href={quarkPanUrl}
            className="rounded-2xl border px-6 py-3 transition-colors hover:bg-fd-accent"
          >
            <span className="block font-medium">夸克网盘下载</span>
            <span className="mt-0.5 block text-xs text-fd-muted-foreground">
              历史版本 · 主题 · 方案
            </span>
          </a>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {android && androidPublic && (
            <a
              href="#android"
              className="rounded-full border px-5 py-2 text-sm font-medium transition-colors hover:bg-fd-accent"
            >
              安卓预览版 ↓
            </a>
          )}
          <Link
            href="/docs/start/installation"
            className="rounded-full border px-5 py-2 text-sm font-medium transition-colors hover:bg-fd-accent"
          >
            安装指引
          </Link>
          {linux && (
            <Link
              href="/docs/reference/linux"
              className="rounded-full border px-5 py-2 text-sm font-medium transition-colors hover:bg-fd-accent"
            >
              Linux 安装指引
            </Link>
          )}
        </div>
        <DownloadStats />
      </div>

      {/* 技巧轮播。紧接下载按钮：装包的空档正好扫一眼「装完能玩什么」 */}
      <TipTicker className="mt-10" />

      {latestNotesGroup.length > 0 && (
        <section className="mt-8 rounded-lg border bg-fd-card/50 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="font-semibold text-fd-foreground">
              本次更新{" "}
              <span className="font-mono text-fd-primary">
                {latestGroup.length > 1
                  ? `v${latestGroupOldest.version} – v${latest.version}`
                  : `v${latest.version}`}
              </span>
            </h2>
            {latest.date && (
              <time className="text-sm text-fd-muted-foreground">
                {latest.date}
              </time>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-4 text-sm leading-relaxed">
            {latestNotesGroup.map((r) => (
              <div key={r.version}>
                {latestNotesGroup.length > 1 && (
                  <div className="mb-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-xs font-medium text-fd-primary">
                      v{r.version}
                    </span>
                    {r.date && (
                      <time className="text-xs text-fd-muted-foreground">
                        {r.date}
                      </time>
                    )}
                  </div>
                )}
                <ReleaseNotes notes={r.notes} />
              </div>
            ))}
          </div>
          <Link
            href="/changelog"
            className="mt-3 inline-block text-sm text-fd-primary hover:underline"
          >
            查看完整更新记录 →
          </Link>
        </section>
      )}

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
        {editions.map((e) => (
          <div key={e.title} className="flex flex-col rounded-lg border p-5">
            <div className="mb-3 flex items-center gap-2">
              <e.icon className="size-5 text-fd-primary" aria-hidden />
              <h2 className="font-semibold">{e.title}</h2>
              {e.badge && (
                <span className="rounded-full bg-fd-primary/10 px-2 py-0.5 text-xs font-medium text-fd-primary">
                  {e.badge}
                </span>
              )}
            </div>
            <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-fd-muted-foreground">
              {e.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* 测试版：默认折叠，正式版入口不受影响。仅 Windows 提供，清单里没有 beta 时整块不渲染。 */}
      {winBeta && (
        <details
          id="beta"
          className="group mt-4 scroll-mt-20 rounded-lg border bg-fd-card/50 p-5"
        >
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 font-semibold">
            <span>测试版</span>
            <span className="font-mono text-fd-primary">
              v{winBeta.version}
            </span>
            <span className="text-sm font-normal text-fd-muted-foreground">
              Windows · 想先试新功能时再看
            </span>
            <span
              aria-hidden
              className="ml-auto text-fd-muted-foreground transition-transform group-open:rotate-90"
            >
              ›
            </span>
          </summary>
          <div className="mt-4 flex flex-col gap-3 text-sm leading-relaxed">
            <p className="text-fd-muted-foreground">
              可能不稳定，升级前请先备份用户数据。测试版装在正式版之上；也可以在设置工具「关于」页的「检查更新」对话框里打开「接收测试版」，由程序提示升级。回退到正式版的方法见{" "}
              <Link
                href="/docs/reference/faq#beta"
                className="text-fd-primary hover:underline"
              >
                测试版与回退
              </Link>
              。
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={winBeta.exeUrl}
                className="rounded-full border px-3 py-1 transition-colors hover:bg-fd-accent"
              >
                x64
                {winBeta.size > 0 && (
                  <span className="ml-1.5 text-xs text-fd-muted-foreground">
                    {sizeMb(winBeta.size)}
                  </span>
                )}
              </a>
              {winBeta.arm64 && (
                <a
                  href={winBeta.arm64.url}
                  className="rounded-full border px-3 py-1 transition-colors hover:bg-fd-accent"
                >
                  ARM64
                  {winBeta.arm64.size > 0 && (
                    <span className="ml-1.5 text-xs text-fd-muted-foreground">
                      {sizeMb(winBeta.arm64.size)}
                    </span>
                  )}
                </a>
              )}
              {winBeta.releaseNotesUrl && (
                <a
                  href={winBeta.releaseNotesUrl}
                  className="rounded-full border px-3 py-1 transition-colors hover:bg-fd-accent"
                >
                  更新说明
                </a>
              )}
            </div>
          </div>
        </details>
      )}

      {/* Linux 卡片：下载直链集中在这一张里（deb / rpm × 两个架构），顶部按钮锚到这里。
          通栏、左说明右链接，免得 4 个链接把单列卡片撑得比别的卡片高一截。 */}
      {linux && (
        <section
          id="linux"
          className="mt-4 scroll-mt-20 rounded-lg border p-5 md:flex md:items-start md:gap-8"
        >
          <div className="md:flex-1">
            <div className="mb-3 flex items-center gap-2">
              <Terminal className="size-5 text-fd-primary" aria-hidden />
              <h2 className="font-semibold">Linux 版</h2>
              <span className="rounded-full bg-fd-primary/10 px-2 py-0.5 text-xs font-medium text-fd-primary">
                Fcitx5
              </span>
            </div>
            <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-fd-muted-foreground">
              <li>
                Ubuntu 22.04+、Deepin 25、Fedora / openSUSE；X11 与 Wayland 均可
              </li>
              <li>装完注销重登，在 Fcitx5 配置里添加清风输入法</li>
              <li>
                已知限制与各桌面的注意事项见{" "}
                <Link
                  href="/docs/reference/linux"
                  className="text-fd-primary hover:underline"
                >
                  Linux 版文档
                </Link>
              </li>
            </ul>
          </div>
          <div className="mt-4 flex flex-col gap-3 md:mt-0 md:w-96">
            {linuxGroups(linux).map((g) => (
              <div
                key={g.label}
                className="rounded-lg border bg-fd-card/50 p-3"
              >
                <div className="mb-2 flex items-baseline gap-2 text-sm">
                  <span className="font-mono font-semibold text-fd-foreground">
                    {g.label}
                  </span>
                  <span className="text-xs text-fd-muted-foreground">
                    {g.hint}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {g.links.map((l) => (
                    <a
                      key={l.href}
                      href={l.href}
                      className="rounded-full border px-3 py-1 text-sm transition-colors hover:bg-fd-accent"
                    >
                      {l.text}
                      <span className="ml-1.5 text-xs text-fd-muted-foreground">
                        {sizeMb(l.size)}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 安卓版卡片。预览期不对外：androidPublic 为 false 时挂 data-unreleased（默认隐藏，
          ?preview=1 可见）。打开开关见 lib/android-gate.ts。 */}
      {android && (
        <section
          id="android"
          {...(androidPublic ? {} : { "data-unreleased": "" })}
          className="mt-4 scroll-mt-20 rounded-lg border p-5 md:flex md:items-start md:gap-8"
        >
          <div className="md:flex-1">
            <div className="mb-3 flex items-center gap-2">
              <Smartphone className="size-5 text-fd-primary" aria-hidden />
              <h2 className="font-semibold">Android 版</h2>
              <span className="rounded-full bg-fd-primary/10 px-2 py-0.5 text-xs font-medium text-fd-primary">
                {android.channel === "preview" ? "预览版" : "Android 8.0+"}
              </span>
            </div>
            <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-fd-muted-foreground">
              <li>
                Android 8.0（API {android.minSdk}）及以上，仅 64 位（
                {android.abi}）
              </li>
              <li>安装后在系统设置里启用清风输入法，并切换为当前输入法</li>
              <li>
                应用内「设置 → 关于 → 检查更新」可查询新版本，也可选择更新通道
              </li>
              <li>
                详细说明见{" "}
                <Link
                  href="/docs/reference/android"
                  className="text-fd-primary hover:underline"
                >
                  Android 版文档
                </Link>
              </li>
            </ul>
          </div>
          <div className="mt-4 flex flex-col gap-3 md:mt-0 md:w-96">
            <div className="rounded-lg border bg-fd-card/50 p-3">
              <div className="mb-2 flex items-baseline gap-2 text-sm">
                <span className="font-mono font-semibold text-fd-foreground">
                  v{android.version}
                </span>
                <span className="text-xs text-fd-muted-foreground">
                  {android.abi}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={android.apkUrl}
                  className="rounded-full border px-3 py-1 text-sm transition-colors hover:bg-fd-accent"
                >
                  下载 APK
                  <span className="ml-1.5 text-xs text-fd-muted-foreground">
                    {sizeMb(android.size)}
                  </span>
                </a>
                <Link
                  href="/changelog/android"
                  className="rounded-full border px-3 py-1 text-sm transition-colors hover:bg-fd-accent"
                >
                  更新记录
                </Link>
              </div>
              {android.sha256 && (
                <p className="mt-2 break-all font-mono text-xs text-fd-muted-foreground">
                  sha256 {android.sha256}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 夸克网盘卡片：直连慢或要旧版本、主题、方案、论坛资料时的备用入口。
          一条总分享链接，内容按目录自取；版式同 Linux 卡片（左说明、右内容）。 */}
      <section
        id="netdisk"
        className="mt-4 scroll-mt-20 rounded-lg border p-5 md:flex md:items-start md:gap-8"
      >
        <div className="md:flex-1">
          <div className="mb-3 flex items-center gap-2">
            <Cloud className="size-5 text-fd-primary" aria-hidden />
            <h2 className="font-semibold">夸克网盘</h2>
            <span className="rounded-full bg-fd-primary/10 px-2 py-0.5 text-xs font-medium text-fd-primary">
              备用下载
            </span>
          </div>
          <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-fd-muted-foreground">
            <li>直连下载较慢或访问受限时可用，也适合找旧版本和各类资源</li>
            <li>无需提取码，打开后按目录自取所需文件</li>
            <li>内容同步自官方发布，更新可能略晚于本页</li>
          </ul>
          <a
            href={quarkPanUrl}
            className="mt-4 inline-block rounded-2xl border px-5 py-2 text-sm font-medium transition-colors hover:bg-fd-accent"
          >
            打开夸克网盘
          </a>
        </div>
        <div className="mt-4 flex flex-col gap-3 md:mt-0 md:w-96">
          {[
            {
              name: "安装包",
              desc: "全部历史版本，按平台（Windows / macOS / Linux）再按版本分目录，每个包附 sha256 校验文件",
            },
            {
              name: "主题",
              desc: "主题市场里的主题文件（.wtheme / .toml）",
            },
            {
              name: "输入方案",
              desc: "市场里的输入方案包（.wpkg），五笔、郑码、虎码、二笔等",
            },
            {
              name: "论坛归档",
              desc: "已停止注册的旧论坛里的教程，以及用户分享的方案、词库、字体等附件",
            },
          ].map((d) => (
            <div key={d.name} className="rounded-lg border bg-fd-card/50 p-3">
              <div className="font-semibold text-fd-foreground text-sm">
                {d.name}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-fd-muted-foreground">
                {d.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-12 rounded-lg border bg-fd-card/50 p-5 text-sm leading-relaxed text-fd-muted-foreground">
        <h2 className="mb-2 font-semibold text-fd-foreground">下载前须知</h2>
        <ul className="list-inside list-disc space-y-1">
          <li>
            Windows 版已做数字签名，但 SmartScreen
            还要看下载量积累的信誉，新版本发布初期仍可能拦截：点「更多信息」→
            「仍要运行」即可继续。
          </li>
          <li>
            macOS 版未做苹果签名与公证，且需要额外授权：先到「系统设置 →
            隐私与安全性」
            放行被拦截的程序，再到「辅助功能」里打开清风输入法，否则标点配对、
            命令直通车按键合成等功能会静默失效。步骤见
            <Link
              href="/docs/reference/macos"
              className="text-fd-primary hover:underline"
            >
              macOS 版
            </Link>
            页。
          </li>
          {linux && (
            <li>
              Linux 版：deb 用{" "}
              <code className="font-mono">sudo apt install ./文件名.deb</code>
              ，rpm（实验性）用{" "}
              <code className="font-mono">sudo dnf install ./文件名.rpm</code>
              ；装完注销重登，再到 Fcitx5 配置里添加清风输入法。步骤与已知限制见
              <Link
                href="/docs/reference/linux"
                className="text-fd-primary hover:underline"
              >
                Linux 版
              </Link>
              页。
            </li>
          )}
          <li>
            第三方码表方案（五笔 98、新世纪、虎码等）见码表仓库{" "}
            <a
              href="https://github.com/huanfeng/WindInputCodeTable"
              className="text-fd-primary hover:underline"
            >
              WindInputCodeTable
            </a>
            。
          </li>
          <li>
            版本变更详情见
            <Link href="/changelog" className="text-fd-primary hover:underline">
              更新记录
            </Link>
            。
          </li>
          <li>
            直连下载较慢或访问受限时，也可从{" "}
            <a href={releasesUrl} className="text-fd-primary hover:underline">
              GitHub Releases
            </a>{" "}
            或{" "}
            <a href="#netdisk" className="text-fd-primary hover:underline">
              夸克网盘
            </a>{" "}
            获取安装包。
          </li>
        </ul>
      </div>

      {/* 「无数字签名」这条须知正上方就是 SmartScreen 的坑，而代码签名证书恰是赞助
          资金的首要用途——入口放在这里，用途与痛点自然衔接 */}
      <p className="mt-8 text-center text-sm text-fd-muted-foreground">
        清风输入法开源免费。如果它帮到了你，欢迎
        <Link href="/sponsor" className="text-fd-primary hover:underline">
          支持这个项目
        </Link>
        。
      </p>
      <p className="mt-2 text-center text-sm text-fd-muted-foreground">
        输入法不上传你输入的内容，联网与本地数据的说明见
        <Link href="/privacy" className="text-fd-primary hover:underline">
          隐私政策
        </Link>
        。
      </p>
    </main>
  );
}
