import {
  ArrowRight,
  Cloud,
  Download,
  ExternalLink,
  FlaskConical,
  History,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CopyCommand } from "@/components/copy-command";
import { CopyHash } from "@/components/copy-hash";
import { DownloadStats } from "@/components/download-stats";
import {
  DownloadSwitcher,
  type PlatformPanel,
  type PlatformTab,
} from "@/components/download-switcher";
import { androidPublic } from "@/lib/android-gate";
import {
  type DownloadChannel,
  type PlatformDownloads,
  type PlatformId,
  platformDownloads,
} from "@/lib/downloads";
import { quarkPanUrl } from "@/lib/shared";

export const metadata: Metadata = {
  title: "下载",
  description:
    "下载清风输入法：Windows（x64 / ARM64）、macOS、Linux（deb / rpm）与 Android，正式版与测试版",
};

function sizeMb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

const linkClass = "text-fd-primary hover:underline";

/** 网盘分享页在新标签打开，下载页留着方便回来换版本。 */
const newTab = { target: "_blank", rel: "noopener noreferrer" } as const;

/** 一个通道（正式版或测试版）的版本信息与下载按钮。 */
function ChannelPanel({
  channel,
  beta,
  platform,
}: {
  channel: DownloadChannel;
  beta: boolean;
  platform: PlatformId;
}) {
  const notesExternal = !channel.notesHref.startsWith("/");
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-mono text-2xl font-bold">v{channel.version}</span>
        {beta && (
          <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-700/80 dark:text-sky-300/80">
            测试版
          </span>
        )}
        {channel.date && (
          <time className="text-sm text-fd-muted-foreground">
            {channel.date} 发布
          </time>
        )}
        {channel.notesHref &&
          (notesExternal ? (
            <a
              href={channel.notesHref}
              className="ms-auto inline-flex items-center gap-1 text-sm text-fd-primary hover:underline"
            >
              本版更新内容
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ) : (
            <Link
              href={channel.notesHref}
              className="ms-auto inline-flex items-center gap-1 text-sm text-fd-primary hover:underline"
            >
              本版更新内容
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ))}
      </div>

      {beta && <BetaNotice platform={platform} />}

      <ul className="mt-4 flex flex-col divide-y rounded-lg border">
        {channel.files.map((f, i) => (
          <li
            key={f.url}
            className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{f.label}</span>
                {f.hint && (
                  <span className="text-sm text-fd-muted-foreground">
                    {f.hint}
                  </span>
                )}
              </div>
              {f.sha256 ? (
                <CopyHash hash={f.sha256} />
              ) : (
                <span
                  className="block truncate font-mono text-xs text-fd-muted-foreground"
                  title={f.name}
                >
                  {f.netdisk
                    ? "pan.quark.cn · 无需提取码"
                    : f.external
                      ? "在 GitHub Releases 下载"
                      : f.name}
                </span>
              )}
            </div>
            <a
              href={f.url}
              {...(f.netdisk ? newTab : {})}
              title={f.external ? undefined : f.name}
              className={
                i === 0
                  ? "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90"
                  : "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-fd-accent"
              }
            >
              {f.netdisk ? (
                <Cloud className="size-4" aria-hidden />
              ) : f.external ? (
                <ExternalLink className="size-4" aria-hidden />
              ) : (
                <Download className="size-4" aria-hidden />
              )}
              {f.netdisk ? "打开网盘" : f.external ? "前往下载" : "下载"}
              {f.size > 0 && (
                <span className="text-xs font-normal opacity-80">
                  {sizeMb(f.size)}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 测试版提示：放在版本号正下方，下载按钮之前，先看到再下。 */
function BetaNotice({ platform }: { platform: PlatformId }) {
  const href =
    platform === "android" ? "/docs/android" : "/docs/reference/faq#beta";
  return (
    <div className="mt-4 flex items-center gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-4 py-2.5 text-sm">
      <FlaskConical
        className="size-4 shrink-0 text-sky-600/70 dark:text-sky-400/70"
        aria-hidden
      />
      <span className="text-fd-foreground">测试版可能不稳定。</span>
      <Link href={href} className={linkClass}>
        了解测试版
      </Link>
    </div>
  );
}

/** 平台下方的说明卡：命令行安装（有的话）与安装要点，各占一行。 */
function PlatformExtra({
  platform,
  notes,
  guide,
  install,
}: {
  platform: string;
  notes: ReactNode[];
  guide: { href: string; text: string };
  /** 包管理器一键安装（只装正式版） */
  install?: ReactNode;
}) {
  return (
    <div className="mt-4 flex flex-col gap-4">
      {install && <div className="rounded-xl border p-5">{install}</div>}
      <div className="rounded-xl border p-5">
        <h3 className="font-semibold">{platform} 安装须知</h3>
        <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm leading-relaxed text-fd-muted-foreground">
          {notes.map((n, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 静态列表，顺序固定
            <li key={i}>{n}</li>
          ))}
        </ul>
        <Link
          href={guide.href}
          className="mt-3 inline-flex items-center gap-1 text-sm text-fd-primary hover:underline"
        >
          {guide.text}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

/** Windows 命令行一键安装：winget 官方仓库与自有 Scoop 桶。 */
function WindowsCliInstall() {
  return (
    <>
      <h3 className="font-semibold">Windows 命令行一键安装</h3>
      <p className="mt-1 text-sm text-fd-muted-foreground">
        用系统自带的
        winget，在终端里执行下面一行即可。装的是正式版，会弹出一次管理员授权；之后用{" "}
        {code("winget upgrade WindInput.WindInput")} 升级。
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <CopyCommand command="winget install WindInput.WindInput" />
      </div>
      <p className="mt-2 text-xs text-fd-muted-foreground">
        新版本要等 winget
        官方仓库审核合并后才能装到，可能比本页的下载晚一段时间。
      </p>
      <p className="mt-4 text-sm text-fd-muted-foreground">
        已装{" "}
        <a href="https://scoop.sh" {...newTab} className={linkClass}>
          Scoop
        </a>{" "}
        的话，也可以在 PowerShell 里执行下面两行，之后用{" "}
        {code("scoop update windinput-np")} 升级。
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <CopyCommand command="scoop bucket add huanfeng https://github.com/huanfeng/scoop-bucket" />
        <CopyCommand command="scoop install huanfeng/windinput-np" />
      </div>
      <p className="mt-2 text-xs text-fd-muted-foreground">
        {code("winget uninstall WindInput.WindInput")} 或{" "}
        {code("scoop uninstall windinput-np")}{" "}
        卸载时保留用户词库与设置；输入法要向系统注册，所以是系统级安装，不是便携版。
      </p>
    </>
  );
}

const code = (s: string) => (
  <code className="rounded bg-fd-muted px-1 py-0.5 font-mono text-xs">{s}</code>
);

const extras: Record<PlatformId, ReactNode> = {
  windows: (
    <PlatformExtra
      platform="Windows"
      notes={[
        "安装版双击安装，自动注册输入法；用户数据在 %APPDATA%\\WindInput\\，升级不丢失",
        "骁龙等 ARM 处理器的设备请选 ARM64 版，与 x64 版不通用",
        "便携版免安装，解压后运行 wind_portable.exe 注册，数据放在程序目录的 userdata；安装包里选「便携解压」也能得到同样的目录",
        "SmartScreen 拦截时，点「更多信息」→「仍要运行」",
      ]}
      guide={{ href: "/docs/start/installation", text: "安装指引" }}
      install={<WindowsCliInstall />}
    />
  ),
  macos: (
    <PlatformExtra
      platform="macOS"
      notes={[
        "未做苹果签名与公证：首次运行到「系统设置 → 隐私与安全性」放行",
        "到「隐私与安全性 → 辅助功能」打开清风输入法，否则标点配对、命令直通车等功能不生效",
        "装好后在「系统设置 → 键盘 → 输入法」里添加清风输入法",
        "没有工具栏，状态显示在菜单栏",
      ]}
      guide={{ href: "/docs/reference/macos", text: "macOS 版说明" }}
    />
  ),
  linux: (
    <PlatformExtra
      platform="Linux"
      notes={[
        <>deb：{code("sudo apt install ./文件名.deb")}</>,
        <>rpm（实验性）：{code("sudo dnf install ./文件名.rpm")}</>,
        "装完注销重新登录，在 Fcitx5 配置里添加清风输入法；X11 与 Wayland 均可",
      ]}
      guide={{ href: "/docs/reference/linux", text: "Linux 版说明与已知限制" }}
    />
  ),
  android: (
    <PlatformExtra
      platform="Android"
      notes={[
        "安卓版处于预览阶段，版本号与电脑版各自独立",
        "安装后在系统设置里启用清风输入法，并切换为当前输入法",
        "覆盖安装即可升级，设置与词库都保留",
        "「设置 → 关于 → 检查更新」可查询新版本",
      ]}
      guide={{ href: "/docs/android", text: "Android 版说明" }}
    />
  ),
};

function panelOf(p: PlatformDownloads): PlatformPanel {
  return {
    stable: p.stable ? (
      <ChannelPanel channel={p.stable} beta={false} platform={p.id} />
    ) : (
      <p className="text-sm text-fd-muted-foreground">
        暂无正式版，请切换到测试版。
      </p>
    ),
    beta: p.beta ? (
      <ChannelPanel channel={p.beta} beta platform={p.id} />
    ) : null,
    extra: extras[p.id],
  };
}

export default function DownloadPage() {
  // 某平台两个通道都没有包时不列（如 Linux 在首个带包的版本之前）。
  const all = platformDownloads().filter((p) => p.stable || p.beta);
  const tabs: PlatformTab[] = all.map((p) => ({
    id: p.id,
    name: p.name,
    requirement: p.requirement,
    version: p.stable?.version ?? null,
    betaVersion: p.beta?.version ?? null,
    hasStable: p.stable != null,
    // 安卓版对外开关（lib/android-gate.ts）关闭时，入口挂 data-unreleased，`?preview=1` 可见
    unreleased: p.id === "android" && !androidPublic,
  }));
  const panels = Object.fromEntries(
    all.map((p) => [p.id, panelOf(p)]),
  ) as Record<PlatformId, PlatformPanel>;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
      <div className="text-center">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <h1 className="text-2xl font-bold tracking-tight">下载清风输入法</h1>
          <DownloadStats />
        </div>
        <p className="mt-2 text-sm text-fd-muted-foreground">
          选择你的系统，正式版适合日常使用，测试版可以抢先体验新功能
        </p>
      </div>

      <div className="mt-6">
        <DownloadSwitcher platforms={tabs} panels={panels} />
      </div>

      <h2 className="mt-12 text-lg font-bold">历史版本与更多资源</h2>
      <div className="mt-4 flex flex-col gap-4">
        <Link
          href="/changelog"
          className="flex items-start gap-3 rounded-xl border p-5 transition-colors hover:border-fd-primary/40 hover:bg-fd-accent"
        >
          <History
            className="mt-0.5 size-5 shrink-0 text-fd-primary"
            aria-hidden
          />
          <span>
            <span className="block font-semibold">更新日志</span>
            <span className="mt-1 block text-sm text-fd-muted-foreground">
              每个版本的更新内容与新功能说明，电脑版与 Android 版分开查看
            </span>
          </span>
        </Link>
        <NetdiskCard />
        <a
          href="https://github.com/huanfeng/WindInputCodeTable"
          className="flex items-start gap-3 rounded-xl border p-5 transition-colors hover:border-fd-primary/40 hover:bg-fd-accent"
        >
          <ExternalLink
            className="mt-0.5 size-5 shrink-0 text-fd-primary"
            aria-hidden
          />
          <span>
            <span className="block font-semibold">第三方码表方案</span>
            <span className="mt-1 block text-sm text-fd-muted-foreground">
              五笔 98、新世纪、虎码等，见码表仓库 WindInputCodeTable
            </span>
          </span>
        </a>
      </div>

      {/* 代码签名证书恰是赞助资金的首要用途，SmartScreen 的坑就在上面的须知里 */}
      <p className="mt-10 text-center text-sm text-fd-muted-foreground">
        清风输入法开源免费。如果它帮到了你，欢迎
        <Link href="/sponsor" className={linkClass}>
          支持这个项目
        </Link>
        。
      </p>
      <p className="mt-2 text-center text-sm text-fd-muted-foreground">
        输入法不上传你输入的内容，联网与本地数据的说明见
        <Link href="/privacy" className={linkClass}>
          隐私政策
        </Link>
        。
      </p>
    </main>
  );
}

/** 夸克网盘：一条总分享链接，历史安装包、主题、方案、论坛资料按目录自取。 */
function NetdiskCard() {
  const dirs = [
    {
      name: "安装包",
      desc: "全部历史版本，按平台（Windows / macOS / Linux / Android）再按版本分目录，每个包附 sha256 校验文件",
    },
    { name: "主题", desc: "主题市场里的主题文件（.wtheme / .toml）" },
    {
      name: "输入方案",
      desc: "市场里的输入方案包（.wpkg），五笔、郑码、虎码、二笔等",
    },
    {
      name: "论坛归档",
      desc: "已停止注册的旧论坛里的教程，以及用户分享的方案、词库、字体等附件",
    },
  ];
  return (
    <section id="netdisk" className="scroll-mt-20 rounded-xl border p-5">
      <div className="flex items-center gap-2">
        <Cloud className="size-5 text-fd-primary" aria-hidden />
        <h3 className="font-semibold">夸克网盘</h3>
        <span className="rounded-full bg-fd-primary/10 px-2 py-0.5 text-xs font-medium text-fd-primary">
          备用下载
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-fd-muted-foreground">
        直连较慢或访问受限时可用，也适合找旧版本和各类资源。无需提取码，内容同步自官方发布，可能略晚于本页。
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {dirs.map((d) => (
          <div key={d.name} className="rounded-lg border bg-fd-card/50 p-3">
            <div className="text-sm font-semibold">{d.name}</div>
            <p className="mt-1 text-xs leading-relaxed text-fd-muted-foreground">
              {d.desc}
            </p>
          </div>
        ))}
      </div>
      <a
        href={quarkPanUrl}
        {...newTab}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-fd-accent"
      >
        <Cloud className="size-4" aria-hidden />
        打开夸克网盘
      </a>
    </section>
  );
}
