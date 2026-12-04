"use client";
import type { SortedResult } from "fumadocs-core/search";
import { useDocsSearch } from "fumadocs-core/search/client";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import type { SearchPage } from "@/app/api/search-index/route";

/**
 * 子串检索：空白分隔的每个词都必须出现在页面里（AND），不区分大小写。
 * 索引与规则的来由见 app/api/search-index/route.ts。
 */
const INDEX_URL = "/api/search-index";
const MAX_PAGES = 12;
const MAX_SECTIONS_PER_PAGE = 4;
const SNIPPET_BEFORE = 28;
const SNIPPET_LEN = 110;

interface IndexedSection {
  a: string;
  h: string;
  x: string;
  /** 小写化的标题与正文，建库时算一次 */
  hl: string;
  xl: string;
}
interface IndexedPage {
  u: string;
  t: string;
  b: string[];
  tl: string;
  s: IndexedSection[];
}

let indexPromise: Promise<IndexedPage[]> | null = null;

function loadIndex(): Promise<IndexedPage[]> {
  if (!indexPromise) {
    indexPromise = fetch(INDEX_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`搜索索引加载失败：${res.status}`);
        return res.json() as Promise<SearchPage[]>;
      })
      .then((pages) =>
        pages.map((p) => ({
          ...p,
          tl: p.t.toLowerCase(),
          s: p.s.map((s) => ({
            ...s,
            hl: s.h.toLowerCase(),
            xl: s.x.toLowerCase(),
          })),
        })),
      )
      .catch((e) => {
        // 失败不缓存：下次打开搜索框时重试
        indexPromise = null;
        throw e;
      });
  }
  return indexPromise;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 结果列表按 Markdown 渲染：转义特殊字符，避免 per_page 一类标识符被读成强调。 */
function escapeMarkdown(s: string) {
  return s.replace(/[\\`*_[\]<>#|]/g, "\\$&");
}

/** 命中词包进 <mark>。先去掉行内代码的反引号：Markdown 渲染不会在代码里解析 <mark>。 */
function highlight(text: string, re: RegExp): string {
  const plain = text.replace(/`/g, "");
  let out = "";
  let i = 0;
  for (const m of plain.matchAll(re)) {
    out += escapeMarkdown(plain.slice(i, m.index));
    out += `<mark>${escapeMarkdown(m[0])}</mark>`;
    i = m.index + m[0].length;
  }
  return out + escapeMarkdown(plain.slice(i));
}

/** 在小节正文里取第一个命中词附近的一段。 */
function snippet(sec: IndexedSection, tokens: string[]): string {
  let pos = -1;
  for (const t of tokens) {
    const i = sec.xl.indexOf(t);
    if (i >= 0 && (pos < 0 || i < pos)) pos = i;
  }
  if (pos < 0) return "";
  const start = Math.max(0, pos - SNIPPET_BEFORE);
  const end = Math.min(sec.x.length, start + SNIPPET_LEN);
  const text = sec.x.slice(start, end).replace(/\s*\n\s*/g, " ");
  return `${start > 0 ? "…" : ""}${text}${end < sec.x.length ? "…" : ""}`;
}

function runSearch(pages: IndexedPage[], query: string): SortedResult[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const re = new RegExp(tokens.map(escapeRegExp).join("|"), "gi");
  const hl = (s: string) => highlight(s, re);

  const scored: { page: IndexedPage; score: number }[] = [];
  for (const page of pages) {
    // 每个词都要在本页某处出现（标题 / 小节标题 / 正文）
    let score = 0;
    let all = true;
    for (const t of tokens) {
      let hit = false;
      if (page.tl.includes(t)) {
        score += 100;
        hit = true;
      }
      for (const s of page.s) {
        if (s.hl.includes(t)) {
          score += 30;
          hit = true;
        }
        if (s.xl.includes(t)) {
          score += 3;
          hit = true;
        }
      }
      if (!hit) {
        all = false;
        break;
      }
    }
    if (all) scored.push({ page, score });
  }
  scored.sort((a, b) => b.score - a.score);

  const results: SortedResult[] = [];
  for (const { page } of scored.slice(0, MAX_PAGES)) {
    results.push({
      id: page.u,
      type: "page",
      url: page.u,
      content: hl(page.t),
      breadcrumbs: page.b,
    });

    // 小节：词覆盖越全、标题命中越多越靠前；同分保持文档顺序
    const secs = page.s
      .map((s, order) => {
        let covered = 0;
        let inHeading = 0;
        for (const t of tokens) {
          const h = s.hl.includes(t);
          const x = s.xl.includes(t);
          if (h || x) covered++;
          if (h) inHeading++;
        }
        return { s, order, rank: covered * 10 + inHeading * 5 };
      })
      .filter((e) => e.rank > 0)
      .sort((a, b) => b.rank - a.rank || a.order - b.order)
      .slice(0, MAX_SECTIONS_PER_PAGE)
      .sort((a, b) => a.order - b.order);

    for (const { s } of secs) {
      const url = s.a ? `${page.u}#${s.a}` : page.u;
      const matchedHeading = tokens.some((t) => s.hl.includes(t));
      if (s.h && matchedHeading) {
        results.push({
          id: `${page.u}#${s.a}:h`,
          type: "heading",
          url,
          content: hl(s.h),
          breadcrumbs: [page.t],
        });
      }
      const text = snippet(s, tokens);
      if (text) {
        results.push({
          id: `${page.u}#${s.a}:t`,
          type: "text",
          url,
          content: hl(text),
          breadcrumbs: s.h ? [page.t, s.h] : [page.t],
        });
      }
    }
  }
  return results;
}

const substringClient = {
  deps: [] as unknown[],
  async search(query: string) {
    return runSearch(await loadIndex(), query);
  },
};

export default function DefaultSearchDialog(props: SharedProps) {
  const { search, setSearch, query } = useDocsSearch({
    client: substringClient,
  });

  return (
    <SearchDialog
      search={search}
      onSearchChange={setSearch}
      isLoading={query.isLoading}
      {...props}
    >
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList items={query.data !== "empty" ? query.data : null} />
      </SearchDialogContent>
    </SearchDialog>
  );
}
