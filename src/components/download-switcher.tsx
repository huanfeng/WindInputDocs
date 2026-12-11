"use client";

import {
  Apple,
  type LucideIcon,
  Monitor,
  Smartphone,
  Terminal,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { readParams, writeParams } from "@/lib/url-state";

export type PlatformKey = "windows" | "macos" | "linux" | "android";
type Channel = "stable" | "beta";

export interface PlatformTab {
  id: PlatformKey;
  name: string;
  requirement: string;
  /** 正式版版本号；该平台还没有正式版时为 null */
  version: string | null;
  /** 测试版版本号；没有时为 null */
  betaVersion: string | null;
  /** 有没有正式版；没有时默认选中测试版、正式版按钮置灰 */
  hasStable: boolean;
  /** 未对外（安卓开关关闭）：挂 data-unreleased，默认被 CSS 藏起来 */
  unreleased?: boolean;
}

export interface PlatformPanel {
  stable: ReactNode;
  beta: ReactNode | null;
  /** 安装说明、备用渠道等只与该平台有关的内容 */
  extra: ReactNode;
}

const ICONS: Record<PlatformKey, LucideIcon> = {
  windows: Monitor,
  macos: Apple,
  linux: Terminal,
  android: Smartphone,
};

/** 按 UA 猜当前系统。猜不出（含 iPhone / iPad）时返回 null，保持默认的 Windows。 */
function detectPlatform(): PlatformKey | null {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return null;
  if (/Macintosh|Mac OS X/i.test(ua)) {
    // iPadOS 默认报桌面 UA，靠触点数区分
    return navigator.maxTouchPoints > 1 ? null : "macos";
  }
  if (/Windows/i.test(ua)) return "windows";
  if (/Linux|X11|CrOS/i.test(ua)) return "linux";
  return null;
}

/**
 * 下载页的「先选平台，再选版本」。
 *
 * 四个平台、两个通道的内容都由服务端渲染进静态 HTML，这里只切换显隐：没有 JS 时
 * 看到的是默认的 Windows 正式版，搜索引擎也能读到全部平台的内容。挂载后按
 * 地址栏参数 > 旧式锚点 > UA 的顺序选中平台，切换时写回 `?platform=&channel=`。
 */
export function DownloadSwitcher({
  platforms,
  panels,
}: {
  platforms: PlatformTab[];
  panels: Record<PlatformKey, PlatformPanel>;
}) {
  const [platform, setPlatform] = useState<PlatformKey>("windows");
  const [channel, setChannel] = useState<Channel>("stable");

  const hasBeta = (id: PlatformKey) => panels[id]?.beta != null;
  const hasStable = (id: PlatformKey) =>
    platforms.find((p) => p.id === id)?.hasStable ?? true;
  /** 想要的通道不可用时换成另一个 */
  const pick = (id: PlatformKey, want: Channel): Channel =>
    !hasStable(id)
      ? "beta"
      : want === "beta" && hasBeta(id)
        ? "beta"
        : "stable";
  const known = (v: string | null): v is PlatformKey =>
    platforms.some((p) => p.id === v);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 只在挂载时读一次地址栏
  useEffect(() => {
    const params = readParams();
    const hash = window.location.hash.slice(1);
    let next: PlatformKey | null = null;
    let nextChannel: Channel = "stable";

    const fromQuery = params.get("platform");
    if (known(fromQuery)) next = fromQuery;
    else if (hash === "beta") {
      // 旧版下载页的「测试版」折叠块只有 Windows
      next = "windows";
      nextChannel = "beta";
    } else if (known(hash)) next = hash;
    else next = detectPlatform();

    if (params.get("channel") === "beta") nextChannel = "beta";
    const p = next ?? "windows";
    setPlatform(p);
    setChannel(pick(p, nextChannel));
  }, []);

  function selectPlatform(id: PlatformKey) {
    const c = pick(id, channel);
    setPlatform(id);
    setChannel(c);
    writeParams({ platform: id, channel: c === "beta" ? "beta" : null });
  }

  function selectChannel(c: Channel) {
    setChannel(c);
    writeParams({ platform, channel: c === "beta" ? "beta" : null });
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="选择平台"
        className="grid grid-cols-2 gap-3 md:grid-cols-4"
      >
        {platforms.map((p) => {
          const Icon = ICONS[p.id];
          const active = p.id === platform;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              id={`tab-${p.id}`}
              aria-selected={active}
              aria-controls={`panel-${p.id}`}
              onClick={() => selectPlatform(p.id)}
              {...(p.unreleased ? { "data-unreleased": "" } : {})}
              className={cn(
                "group flex h-full flex-col gap-3 rounded-xl border bg-fd-card p-4 text-left transition-all",
                active
                  ? "border-fd-primary shadow-md ring-1 ring-fd-primary"
                  : "hover:-translate-y-0.5 hover:border-fd-primary/40 hover:shadow-sm",
              )}
            >
              {/* 第一层：平台图标 + 名称，系统要求退为一行小字 */}
              <span className="flex w-full items-center gap-3">
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                    active
                      ? "bg-fd-primary text-fd-primary-foreground"
                      : "bg-fd-muted text-fd-muted-foreground group-hover:text-fd-primary",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold leading-tight">
                    {p.name}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-fd-muted-foreground">
                    {p.requirement}
                  </span>
                </span>
              </span>
              {/* 第二层：版本，分隔线隔开，通道用色块标签区分 */}
              <span className="mt-auto flex w-full flex-col gap-1.5 border-t border-dashed pt-3 text-xs">
                {/* 没有正式版也占一行，各卡片的版本区才对得齐 */}
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[11px] font-medium leading-none",
                      p.version
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-fd-muted text-fd-muted-foreground",
                    )}
                  >
                    正式版
                  </span>
                  {p.version ? (
                    <span className="truncate font-mono font-semibold text-fd-foreground">
                      v{p.version}
                    </span>
                  ) : (
                    <span className="text-fd-muted-foreground">暂无</span>
                  )}
                </span>
                {p.betaVersion && (
                  <span className="flex items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium leading-none text-sky-700/80 dark:text-sky-300/80">
                      测试版
                    </span>
                    <span className="truncate font-mono text-fd-muted-foreground">
                      v{p.betaVersion}
                    </span>
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {platforms.map((p) => {
        const panel = panels[p.id];
        const beta = panel.beta != null;
        const active = p.id === platform;
        const shown: Channel = p.hasStable ? "stable" : "beta";
        return (
          <section
            key={p.id}
            id={`panel-${p.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${p.id}`}
            hidden={!active}
            {...(p.unreleased ? { "data-unreleased": "" } : {})}
          >
            <div className="mt-6 rounded-xl border bg-fd-card p-5 shadow-sm md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold">{p.name} 版</h2>
                <div className="flex items-center gap-2">
                  {(!beta || !p.hasStable) && (
                    <span className="text-xs text-fd-muted-foreground">
                      {beta ? "目前只有测试版" : "暂无测试版"}
                    </span>
                  )}
                  <fieldset className="inline-flex rounded-lg border bg-fd-muted/50 p-0.5 text-sm">
                    <legend className="sr-only">版本通道</legend>
                    {(["stable", "beta"] as const).map((c) => {
                      // 未选中的平台（含无 JS 的首屏）显示它的默认通道
                      const on = (active ? channel : shown) === c;
                      const disabled = c === "beta" ? !beta : !p.hasStable;
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={disabled}
                          aria-pressed={on}
                          onClick={() => selectChannel(c)}
                          className={cn(
                            "rounded-md px-3 py-1 font-medium transition-colors",
                            on
                              ? "bg-fd-background text-fd-foreground shadow-sm"
                              : "text-fd-muted-foreground hover:text-fd-foreground",
                            disabled &&
                              "cursor-not-allowed opacity-50 hover:text-fd-muted-foreground",
                          )}
                        >
                          {c === "stable" ? "正式版" : "测试版"}
                        </button>
                      );
                    })}
                  </fieldset>
                </div>
              </div>
              {p.hasStable && (
                <div
                  hidden={(active ? channel : shown) !== "stable"}
                  className="mt-5"
                >
                  {panel.stable}
                </div>
              )}
              {beta && (
                <div
                  hidden={(active ? channel : shown) !== "beta"}
                  className="mt-5"
                >
                  {panel.beta}
                </div>
              )}
            </div>
            {panel.extra}
          </section>
        );
      })}
    </div>
  );
}
