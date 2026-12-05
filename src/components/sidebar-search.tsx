"use client";

import Link from "fumadocs-core/link";
import type { SortedResult } from "fumadocs-core/search";
import { buttonVariants } from "fumadocs-ui/components/ui/button";
import { SidebarCollapseTrigger } from "fumadocs-ui/layouts/notebook/slots/sidebar";
import { History, PanelLeft, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { findPages, preloadSearchIndex, searchDocs } from "@/components/search";
import { cn } from "@/lib/cn";

/**
 * 文档侧栏顶部的搜索框，只搜文档（顶栏的搜索在站内各处都有，读者分不清范围）。
 * 与离线文档的体验一致：框常驻，输入即出结果，不弹全屏对话框。
 *
 * 结果面板用 fixed 定位：侧栏本身是滚动容器，absolute 会被它裁掉。
 */

/** 结果里的 `<mark>` 与反斜杠转义来自 search.tsx 的 Markdown 高亮，这里还原成节点。 */
function renderMarked(content: string): ReactNode {
  return content.split(/<\/?mark>/).map((part, i) => {
    const text = part.replace(/\\(.)/g, "$1");
    // 奇数段是命中词；同一位置的文本在重渲染间不会变，用拼接位置作 key 足够
    // biome-ignore lint/suspicious/noArrayIndexKey: 静态切分，顺序固定
    return i % 2 ? <mark key={i}>{text}</mark> : <span key={i}>{text}</span>;
  });
}

/** find：在全部文档里逐处跳转，必要时自动换页；list：列出结果，点击跳转。 */
type Mode = "find" | "list";
const MODE_KEY = "doc-search-mode-v2";

/** 本页里所有命中的位置。只收可见文字：未发布内容与折叠起来的内容不算。 */
function collectRanges(root: Element, query: string): Range[] {
  const needle = query.toLowerCase();
  const ranges: Range[] = [];
  const visible = new Map<Element, boolean>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest("script,style")) continue;
    let ok = visible.get(el);
    if (ok === undefined) {
      ok = el.checkVisibility ? el.checkVisibility() : true;
      visible.set(el, ok);
    }
    if (!ok) continue;
    const text = (n.textContent ?? "").toLowerCase();
    for (
      let i = text.indexOf(needle);
      i >= 0;
      i = text.indexOf(needle, i + 1)
    ) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + needle.length);
      ranges.push(r);
    }
  }
  return ranges;
}

function paintHighlights(all: Range[], current: Range | undefined) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.set("find-all", new Highlight(...all));
  if (current) CSS.highlights.set("find-current", new Highlight(current));
  else CSS.highlights.delete("find-current");
}

function clearHighlights() {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.delete("find-all");
  CSS.highlights.delete("find-current");
}

const HISTORY_KEY = "doc-search-history";
const HISTORY_MAX = 8;

function loadHistory(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface PanelPos {
  left: number;
  top: number;
  width: number;
  /** 输入框本身的宽度：历史浮层与它等宽 */
  boxWidth: number;
}

/** 侧栏顶部的平台切换：电脑版与 Android 版是两棵独立的文档树（后者是 content/docs/android 根目录）。 */
function PlatformSwitch({ pathname }: { pathname: string }) {
  const android =
    pathname === "/docs/android" || pathname.startsWith("/docs/android/");
  const items = [
    { href: "/docs", label: "电脑版", on: !android },
    { href: "/docs/android", label: "Android 版", on: android },
  ];
  return (
    <div className="grid grid-cols-2 rounded-lg bg-fd-secondary/60 p-0.5 text-xs font-medium">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={cn(
            "rounded-md py-1 text-center transition-colors",
            t.on
              ? "bg-fd-background text-fd-foreground shadow-sm"
              : "text-fd-muted-foreground hover:text-fd-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function SidebarBanner({
  className,
  platforms,
  ...props
}: {
  className?: string;
  /** 安卓版对外开放时才显示平台切换 */
  platforms?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SortedResult[] | null>(null);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<PanelPos | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>("find");
  const [found, setFound] = useState({ count: 0, index: 0 });
  const [hitPages, setHitPages] = useState<string[]>([]);
  const rangesRef = useRef<Range[]>([]);
  /** 换页后落在新页的哪一端：首个或最后一个命中；null 表示不是由翻页触发 */
  const landRef = useRef<{ at: "first" | "last"; hops: number } | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  // 读不到存储就用默认值（隐私模式等）
  useEffect(() => {
    try {
      if (localStorage.getItem(MODE_KEY) === "list") setMode("list");
    } catch {}
  }, []);

  function switchMode(m: Mode) {
    setMode(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {}
    inputRef.current?.focus();
  }

  const q = query.trim();

  // 搜索历史：按 Enter、点结果、翻到下一处时记下当前词，最新的排最前
  const [history, setHistory] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => setHistory(loadHistory()), []);
  const showHistory = historyOpen && history.length > 0;
  function saveHistory(word: string) {
    const w = word.trim();
    if (!w) return;
    const next = [w, ...loadHistory().filter((x) => x !== w)].slice(
      0,
      HISTORY_MAX,
    );
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {}
  }
  function clearHistory() {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {}
  }
  // 结果面板只是临时浮层：点外面、点结果、Esc 都只收起它，查询词留着，
  // 方便接着切到「逐处跳转」或在落地页上看高亮
  const [panelOpen, setPanelOpen] = useState(true);
  const open = q.length > 0 && mode === "list" && panelOpen;

  // 哪些页面含有这个词（来自搜索索引，按侧栏顺序）
  useEffect(() => {
    if (mode !== "find" || !q) {
      setHitPages([]);
      return;
    }
    let stale = false;
    findPages(q)
      .then((u) => !stale && setHitPages(u))
      .catch(() => !stale && setHitPages([]));
    return () => {
      stale = true;
    };
  }, [mode, q]);

  function focusHit(ranges: Range[], index: number) {
    setFound({ count: ranges.length, index });
    paintHighlights(ranges, ranges[index]);
    ranges[index]?.startContainer.parentElement?.scrollIntoView({
      block: "center",
    });
  }

  // 本页命中：高亮全部，当前项用另一种颜色并滚到视口中央
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname 只用来在换页后重新查找；hitPages 只在落地后无命中时翻页用
  useEffect(() => {
    if (!q) {
      rangesRef.current = [];
      landRef.current = null;
      setFound({ count: 0, index: 0 });
      clearHighlights();
      return;
    }
    const root = document.getElementById("nd-page");
    const ranges = root ? collectRanges(root, q) : [];
    rangesRef.current = ranges;
    if (mode === "list") {
      // 列表模式只在页面上标出命中，不滚动、不翻页
      landRef.current = null;
      setFound({ count: ranges.length, index: 0 });
      paintHighlights(ranges, undefined);
      return clearHighlights;
    }
    const land = landRef.current;
    landRef.current = null;
    if (ranges.length === 0) {
      setFound({ count: 0, index: 0 });
      clearHighlights();
      // 索引说有、页面上却看不到（折叠或跨元素）：翻页途中就接着往下一页走
      if (land && land.hops < hitPages.length) {
        goToPage(land.at === "first" ? 1 : -1, land.hops + 1);
      }
      return;
    }
    focusHit(ranges, land?.at === "last" ? ranges.length - 1 : 0);
    return clearHighlights;
  }, [mode, q, pathname]);

  /** 跳到下一个（delta=1）或上一个含命中的页面。 */
  function goToPage(delta: 1 | -1, hops = 1) {
    if (hitPages.length === 0) return;
    const here = hitPages.indexOf(pathname);
    let next: number;
    if (here >= 0) next = (here + delta + hitPages.length) % hitPages.length;
    else next = delta > 0 ? 0 : hitPages.length - 1;
    const target = hitPages[next];
    landRef.current = { at: delta > 0 ? "first" : "last", hops };
    if (target === pathname) {
      // 只有这一页含该词：回绕到本页另一端
      const ranges = rangesRef.current;
      landRef.current = null;
      if (ranges.length) focusHit(ranges, delta > 0 ? 0 : ranges.length - 1);
      return;
    }
    router.push(target);
  }

  const canStep = found.count > 0 || hitPages.length > 0;
  const status =
    hitPages.length === 0
      ? "没有找到"
      : found.count > 0
        ? `本页 ${found.index + 1}/${found.count} · 共 ${hitPages.length} 页`
        : `本页没有 · 共 ${hitPages.length} 页`;

  function step(delta: 1 | -1) {
    saveHistory(q);
    const ranges = rangesRef.current;
    const i = found.index + delta;
    if (ranges.length > 0 && i >= 0 && i < ranges.length) {
      focusHit(ranges, i);
      return;
    }
    // 走到本页尽头：去下一页（或上一页）的第一处（最后一处）
    goToPage(delta);
  }

  useEffect(() => {
    if (!open) {
      setResults(null);
      return;
    }
    let stale = false;
    searchDocs(query)
      .then((r) => {
        if (stale) return;
        setResults(r);
        setActive(0);
      })
      .catch(() => {
        if (!stale) setResults([]);
      });
    return () => {
      stale = true;
    };
  }, [query, open]);

  // 面板位置跟随输入框；窗口缩放、侧栏滚动后都要重算
  useEffect(() => {
    if (!open && !showHistory) return;
    const update = () => {
      const r = boxRef.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(Math.max(r.width, 440), window.innerWidth - 16);
      const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
      setPos({ left, top: r.bottom + 6, width, boxWidth: r.width });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, showHistory]);

  // 点到搜索框与面板之外就收起
  useEffect(() => {
    if (!open && !historyOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (boxRef.current?.contains(t)) return;
      if ((t as Element).closest?.("[data-sidebar-search-panel]")) return;
      setPanelOpen(false);
      setHistoryOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, historyOpen]);

  // 全局快捷键：Ctrl/⌘+K 或 / 聚焦搜索框；F3、Ctrl+G 在页面任意位置跳下一处（加 Shift 为上一处）。
  // 处理函数每次渲染都换新，用 ref 取最新的，监听只挂一次
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    const t = e.target as HTMLElement | null;
    const typing =
      !!t &&
      (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const mod = e.ctrlKey || e.metaKey;
    const focusBox = () => {
      // 侧栏收起或在手机抽屉里时没有输入框，别白吞浏览器自己的快捷键
      if (!inputRef.current) return;
      e.preventDefault();
      inputRef.current.focus();
      inputRef.current.select();
    };
    if (mod && !e.altKey && e.key.toLowerCase() === "k") focusBox();
    else if (e.key === "/" && !mod && !e.altKey && !typing) focusBox();
    else if (
      mode === "find" &&
      q &&
      (e.key === "F3" || (mod && !e.altKey && e.key.toLowerCase() === "g"))
    ) {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    } else if (e.key === "Escape" && q && !typing) setQuery("");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keysRef.current(e);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const links = (results ?? []).map((r) => r.url);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      if (historyOpen) setHistoryOpen(false);
      else if (open) setPanelOpen(false);
      else setQuery("");
    } else if (mode === "find") {
      if (e.key === "Enter") {
        e.preventDefault();
        step(e.shiftKey ? -1 : 1);
      }
    } else if (e.key === "Enter" && !links[active]) {
      saveHistory(q);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, links.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && links[active]) {
      saveHistory(q);
      window.location.assign(links[active]);
    }
  }

  // 方向键移动高亮项时让它滚进可视区；results 变了也要重新对齐
  // biome-ignore lint/correctness/useExhaustiveDependencies: 依赖只用来触发
  useEffect(() => {
    document
      .querySelector("[data-sidebar-search-panel] [data-active=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [active, results]);

  return (
    <div
      className={cn("flex flex-col gap-1.5 ps-4 pe-3 pt-3", className)}
      {...props}
    >
      {platforms && <PlatformSwitch pathname={pathname} />}
      <div className="flex items-center gap-2">
        <div
          ref={boxRef}
          className="relative flex min-w-0 flex-1 items-center rounded-lg border bg-fd-secondary/50 text-sm focus-within:border-fd-primary focus-within:bg-fd-background"
        >
          <Search
            className="pointer-events-none absolute start-2.5 size-3.5 text-fd-muted-foreground"
            aria-hidden
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setHistoryOpen(false);
              setQuery(e.target.value);
              setPanelOpen(true);
            }}
            onFocus={() => {
              preloadSearchIndex();
              setPanelOpen(true);
            }}
            onKeyDown={onKeyDown}
            placeholder={
              mode === "find" ? "查找文档 Ctrl+K" : "搜索文档 Ctrl+K"
            }
            aria-label="搜索文档"
            autoComplete="off"
            className="h-8 w-full min-w-0 bg-transparent ps-8 pe-7 outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              aria-label="清除搜索"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="absolute end-1.5 rounded p-0.5 text-fd-muted-foreground hover:text-fd-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : (
            history.length > 0 && (
              <button
                type="button"
                aria-label="最近搜索"
                title="最近搜索"
                onClick={() => setHistoryOpen((v) => !v)}
                className="absolute end-1.5 rounded p-0.5 text-fd-muted-foreground hover:text-fd-foreground"
              >
                <History className="size-3.5" />
              </button>
            )
          )}
        </div>

        <SidebarCollapseTrigger
          className={cn(
            buttonVariants({ color: "ghost", size: "icon-sm" }),
            "-me-1.5 shrink-0 text-fd-muted-foreground",
          )}
        >
          <PanelLeft />
        </SidebarCollapseTrigger>
      </div>

      <div className="flex items-center gap-1 text-xs text-fd-muted-foreground">
        {(["find", "list"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => switchMode(m)}
            title={
              m === "find"
                ? "在页面上标出关键词，用上一处 / 下一处依次跳转，可跨页"
                : "把含关键词的页面与段落列成清单，点哪条去哪条"
            }
            data-active={mode === m}
            className="rounded-md px-2 py-0.5 hover:text-fd-foreground data-[active=true]:bg-fd-accent data-[active=true]:text-fd-accent-foreground"
          >
            {m === "find" ? "全文查找" : "搜索结果"}
          </button>
        ))}
      </div>
      {mode === "find" && q && (
        <div className="flex items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate tabular-nums text-fd-muted-foreground">
            {status}
          </span>
          <button
            type="button"
            title="上一处（Shift+Enter 或 Shift+F3）"
            disabled={!canStep}
            onClick={() => step(-1)}
            className="shrink-0 rounded-md border px-2 py-0.5 font-medium hover:bg-fd-accent disabled:opacity-40"
          >
            上一处
          </button>
          <button
            type="button"
            title="下一处（Enter 或 F3）"
            disabled={!canStep}
            onClick={() => step(1)}
            className="shrink-0 rounded-md bg-fd-primary px-2 py-0.5 font-medium text-fd-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            下一处
          </button>
        </div>
      )}

      {showHistory && pos && (
        <div
          data-sidebar-search-panel
          style={{ left: pos.left, top: pos.top, width: pos.boxWidth }}
          className="fixed z-50 rounded-xl border bg-fd-popover p-1.5 text-sm text-fd-popover-foreground shadow-lg"
        >
          <div className="flex items-center justify-between px-2.5 py-1 text-xs text-fd-muted-foreground">
            <span>最近搜索</span>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                clearHistory();
                setHistoryOpen(false);
              }}
              className="hover:text-fd-foreground"
            >
              清除
            </button>
          </div>
          {history.map((h) => (
            <button
              key={h}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setQuery(h);
                setPanelOpen(true);
                setHistoryOpen(false);
                inputRef.current?.focus();
              }}
              className="block w-full truncate rounded-md px-2.5 py-1.5 text-start hover:bg-fd-accent"
            >
              {h}
            </button>
          ))}
        </div>
      )}

      {open && pos && results && (
        <div
          data-sidebar-search-panel
          style={{
            left: pos.left,
            top: pos.top,
            width: pos.width,
            maxHeight: Math.min(560, window.innerHeight - pos.top - 12),
          }}
          className="fixed z-50 overflow-y-auto rounded-xl border bg-fd-popover p-1.5 text-fd-popover-foreground shadow-lg"
        >
          {results.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-fd-muted-foreground">
              没有找到「{query.trim()}
              」。多个词请用空格分开，每个词都要出现在同一页。
            </p>
          ) : (
            results.map((r, i) => (
              <Link
                key={r.id}
                href={r.url}
                data-active={i === active}
                onClick={() => {
                  saveHistory(q);
                  setPanelOpen(false);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-sm data-[active=true]:bg-fd-accent",
                  "[&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-fd-primary",
                  r.type === "page" && "mt-1 font-medium first:mt-0",
                  r.type !== "page" && "ms-3 text-fd-muted-foreground",
                )}
              >
                {r.type === "page" && r.breadcrumbs?.length ? (
                  <span className="me-2 text-xs text-fd-muted-foreground">
                    {r.breadcrumbs.join(" › ")}
                  </span>
                ) : null}
                {renderMarked(r.content as string)}
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
