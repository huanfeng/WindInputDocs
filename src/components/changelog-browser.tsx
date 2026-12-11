"use client";

import { BookOpen, Download } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { ShotButtons, useShotMode } from "@/components/changelog-shot";
import { type ChangelogPlatform, panelKey } from "@/lib/changelog-key";
import { cn } from "@/lib/cn";
import { readParams, writeParams } from "@/lib/url-state";

type Tab = "notes" | "guide";

export interface ChangelogVersion {
  version: string;
  date?: string;
  beta: boolean;
  /** 新功能指南的条目数；0 表示这一版没有指南页签 */
  guideCount: number;
}

export interface ChangelogPlatformData {
  id: ChangelogPlatform;
  label: string;
  versions: ChangelogVersion[];
}

export interface VersionPanel {
  notes: ReactNode;
  guide: ReactNode | null;
}

function hrefOf(platform: ChangelogPlatform, version: string, tab: Tab) {
  const q = new URLSearchParams();
  if (platform === "android") q.set("platform", "android");
  q.set("v", version);
  if (tab === "guide") q.set("tab", "guide");
  return `/changelog?${q}`;
}

/** 普通左键才拦截；Ctrl / ⌘ / 中键照常按链接打开新标签。 */
function plainClick(e: MouseEvent) {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
}

/**
 * 更新日志的版本浏览：平台 × 版本 × 页签（更新内容 / 新功能指南）。
 *
 * 所有版本的内容都由服务端渲染进静态 HTML，这里只切换显隐——没有 JS 时显示电脑版最新
 * 一版，搜索引擎能读到全部内容。挂载后读 `?platform=&v=&tab=`（也认旧式 `#v0.136.0`
 * 锚点），切换时写回地址栏。
 */
export function ChangelogBrowser({
  platforms,
  panels,
}: {
  platforms: ChangelogPlatformData[];
  panels: Record<string, VersionPanel>;
}) {
  const first = platforms[0];
  const [platform, setPlatform] = useState<ChangelogPlatform>(first.id);
  const [version, setVersion] = useState(first.versions[0]?.version ?? "");
  const [tab, setTab] = useState<Tab>("notes");
  const shot = useShotMode();

  const current = platforms.find((p) => p.id === platform) ?? first;
  const entry =
    current.versions.find((v) => v.version === version) ?? current.versions[0];
  const shownTab: Tab =
    tab === "guide" && entry?.guideCount ? "guide" : "notes";

  // biome-ignore lint/correctness/useExhaustiveDependencies: 只在挂载时读一次地址栏
  useEffect(() => {
    const params = readParams();
    const p = platforms.find((x) => x.id === params.get("platform")) ?? first;
    const hashV = window.location.hash.match(/^#v(.+)$/)?.[1];
    const wanted =
      params.get("v") ?? (hashV ? decodeURIComponent(hashV) : null);
    const wantGuide = params.get("tab") === "guide";
    let v = p.versions.find((x) => x.version === wanted?.replace(/^v/, ""));
    // 只说要看指南、没指定版本（旧的 /whats-new 跳过来）：取最近一个有指南的版本
    if (!v && wantGuide) v = p.versions.find((x) => x.guideCount > 0);
    v ??= p.versions[0];
    setPlatform(p.id);
    if (v) setVersion(v.version);
    setTab(wantGuide ? "guide" : "notes");
  }, []);

  function select(p: ChangelogPlatform, v: string, t: Tab = tab) {
    const data = platforms.find((x) => x.id === p) ?? first;
    const target = data.versions.find((x) => x.version === v);
    const nextTab: Tab =
      t === "guide" && target?.guideCount ? "guide" : "notes";
    setPlatform(p);
    setVersion(v);
    setTab(t);
    writeParams({
      platform: p === "android" ? "android" : null,
      v,
      tab: nextTab === "guide" ? "guide" : null,
    });
  }

  function selectPlatform(p: ChangelogPlatform) {
    const data = platforms.find((x) => x.id === p) ?? first;
    select(p, data.versions[0]?.version ?? "", "notes");
  }

  return (
    <div>
      {platforms.length > 1 && (
        <div
          role="tablist"
          aria-label="平台"
          className="mt-6 flex gap-1 border-b"
        >
          {platforms.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={p.id === platform}
              onClick={() => selectPlatform(p.id)}
              className={cn(
                "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
                p.id === platform
                  ? "border-fd-primary text-fd-primary"
                  : "border-transparent text-fd-muted-foreground hover:text-fd-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8">
        {/* 桌面端：竖向版本列表 */}
        <nav aria-label="版本" className="max-md:hidden">
          {platforms.map((p) => (
            <ul
              key={p.id}
              hidden={p.id !== platform}
              className="sticky top-20 flex max-h-[calc(100vh-7rem)] flex-col gap-0.5 overflow-y-auto pe-1"
            >
              {p.versions.map((v) => {
                const active =
                  p.id === platform && v.version === entry?.version;
                return (
                  <li key={v.version}>
                    <a
                      href={hrefOf(p.id, v.version, "notes")}
                      aria-current={active ? "true" : undefined}
                      onClick={(e) => {
                        if (!plainClick(e)) return;
                        e.preventDefault();
                        select(p.id, v.version);
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                        active
                          ? "bg-fd-primary/10 text-fd-primary"
                          : "text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-foreground",
                      )}
                    >
                      <span className="truncate font-mono">v{v.version}</span>
                      {v.date && (
                        <span className="ms-auto shrink-0 text-xs opacity-70">
                          {v.date.slice(5)}
                        </span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          ))}
        </nav>

        {/* 移动端：下拉选择 */}
        <label className="flex items-center gap-2 text-sm md:hidden">
          <span className="shrink-0 text-fd-muted-foreground">版本</span>
          <select
            value={entry?.version}
            onChange={(e) => select(platform, e.target.value)}
            className="w-full rounded-lg border bg-fd-background px-3 py-2 font-mono text-sm"
          >
            {current.versions.map((v) => (
              <option key={v.version} value={v.version}>
                v{v.version}
                {v.beta ? "（测试版）" : ""}
                {v.date ? `  ${v.date}` : ""}
              </option>
            ))}
          </select>
        </label>

        <div className="min-w-0 max-md:mt-6">
          {platforms.flatMap((p) =>
            p.versions.map((v) => {
              const panel = panels[panelKey(p.id, v.version)];
              if (!panel) return null;
              const active = p.id === platform && v.version === entry?.version;
              return (
                <article
                  key={panelKey(p.id, v.version)}
                  hidden={!active}
                  aria-labelledby={`h-${p.id}-${v.version}`}
                >
                  <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2
                      id={`h-${p.id}-${v.version}`}
                      className="font-mono text-2xl font-bold"
                    >
                      v{v.version}
                    </h2>
                    {v.beta && (
                      <span className="self-center rounded-full bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-700/80 dark:text-sky-300/80">
                        测试版
                      </span>
                    )}
                    {v.date && (
                      <time className="text-sm text-fd-muted-foreground">
                        {v.date}
                      </time>
                    )}
                    {/* 只有列表最上面那个测试版还能下载，更早的已被取代 */}
                    {v.beta && v.version === p.versions[0]?.version && (
                      <a
                        data-shot-exclude=""
                        href={
                          p.id === "android"
                            ? "/download?platform=android&channel=beta"
                            : "/download?channel=beta"
                        }
                        className="ms-auto inline-flex items-center gap-1 text-sm text-fd-primary hover:underline"
                      >
                        <Download className="size-3.5" aria-hidden />
                        下载测试版
                      </a>
                    )}
                    {shot && active && (
                      <ShotButtons
                        headingId={`h-${p.id}-${v.version}`}
                        fileName={`${p.id === "android" ? "android" : "pc"}-v${v.version}.png`}
                        className={
                          v.beta && v.version === p.versions[0]?.version
                            ? ""
                            : "ms-auto"
                        }
                      />
                    )}
                  </header>

                  {panel.guide && (
                    <div
                      role="tablist"
                      data-shot-exclude=""
                      className="mt-4 flex gap-1 border-b"
                    >
                      {(["notes", "guide"] as const).map((t) => {
                        const on = active ? shownTab === t : t === "notes";
                        return (
                          <a
                            key={t}
                            role="tab"
                            aria-selected={on}
                            href={hrefOf(p.id, v.version, t)}
                            onClick={(e) => {
                              if (!plainClick(e)) return;
                              e.preventDefault();
                              select(p.id, v.version, t);
                            }}
                            className={cn(
                              "-mb-px border-b-2 px-3 py-1.5 text-sm font-medium transition-colors",
                              on
                                ? "border-fd-primary text-fd-foreground"
                                : "border-transparent text-fd-muted-foreground hover:text-fd-foreground",
                            )}
                          >
                            {t === "notes"
                              ? "更新内容"
                              : `新功能指南（${v.guideCount}）`}
                          </a>
                        );
                      })}
                    </div>
                  )}

                  <div
                    data-shot-notes=""
                    hidden={active && shownTab !== "notes"}
                    className="mt-5"
                  >
                    {panel.notes}
                    {panel.guide && (
                      <button
                        type="button"
                        data-shot-exclude=""
                        onClick={() => select(p.id, v.version, "guide")}
                        className="mt-6 inline-flex items-center gap-2 rounded-lg border bg-fd-card px-3.5 py-2 text-sm transition-colors hover:border-fd-primary/40 hover:bg-fd-primary/5"
                      >
                        <BookOpen
                          className="size-4 text-fd-primary"
                          aria-hidden
                        />
                        本版 {v.guideCount} 项新功能有设置说明
                      </button>
                    )}
                  </div>
                  {panel.guide && (
                    <div
                      data-shot-exclude=""
                      hidden={!active || shownTab !== "guide"}
                      className="mt-5"
                    >
                      {panel.guide}
                    </div>
                  )}
                </article>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
