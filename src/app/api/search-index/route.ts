import type { StructuredData } from "fumadocs-core/mdx-plugins";
import {
  getUnreleasedAnchors,
  hasUnreleasedTexts,
  isUnreleasedText,
} from "@/lib/since-index";
import { getVisiblePageTree, isUnreleasedPage, source } from "@/lib/source";

export const revalidate = false;

/**
 * 站内搜索索引：每页拆成若干小节的纯文本，客户端用子串匹配检索
 * （components/search.tsx）。
 *
 * 不用分词库。中文分词会把「候选窗右键」拆成词再取并集，命中一堆无关页；英文标识符
 * （per_page、wubi86）又按整词匹配，搜前缀就漏。子串匹配对这两类都符合直觉，
 * 而且索引只有纯文本，体积是倒排索引的零头。
 *
 * 未发布内容的摘除规则与正文隐藏同源：整页未发布不进索引；页内未发布的小节、
 * 表格行、列表项从索引里摘掉——它们藏得住显示，藏不住搜索。
 */
export interface SearchSection {
  /** 标题锚点；空串表示页首（第一个标题之前的内容） */
  a: string;
  /** 小节标题；页首为空串 */
  h: string;
  /** 小节正文，段落以换行分隔 */
  x: string;
}

export interface SearchPage {
  u: string;
  t: string;
  /** 面包屑：所在分区名（不含页面自己） */
  b: string[];
  s: SearchSection[];
}

/** url → 所在文件夹名链，用于同名页面的区分（「方案设置」在设置说明和配置文件里各有一页）。 */
function breadcrumbsByUrl(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const walk = (
    children: ReturnType<typeof getVisiblePageTree>["children"],
    trail: string[],
  ) => {
    for (const node of children) {
      if (node.type === "page") map.set(node.url, trail);
      else if (node.type === "folder") {
        const name = typeof node.name === "string" ? node.name : "";
        const next = name ? [...trail, name] : trail;
        if (node.index) map.set(node.index.url, trail);
        walk(node.children, next);
      }
    }
  };
  walk(getVisiblePageTree().children, []);
  return map;
}

export async function GET() {
  const crumbs = breadcrumbsByUrl();
  const pages: SearchPage[] = [];

  for (const page of source.getPages()) {
    if (isUnreleasedPage(page.url)) continue;

    const raw = page.data.structuredData as
      | StructuredData
      | (() => StructuredData | Promise<StructuredData>);
    const data = typeof raw === "function" ? await raw() : raw;

    const anchors = getUnreleasedAnchors(page.url);
    const checkTexts = hasUnreleasedTexts(page.url);

    const headings = new Map<string, string>();
    for (const h of data.headings) {
      if (!anchors.has(h.id)) headings.set(h.id, h.content);
    }

    // 保持文档顺序：页首 → 各标题。按 heading id 归拢内容
    const bodies = new Map<string, string[]>([["", []]]);
    for (const id of headings.keys()) bodies.set(id, []);
    for (const c of data.contents) {
      const key = c.heading ?? "";
      if (key && anchors.has(key)) continue;
      if (checkTexts && isUnreleasedText(page.url, c.content)) continue;
      bodies.get(key)?.push(c.content);
    }

    const sections: SearchSection[] = [];
    for (const [id, texts] of bodies) {
      const h = id ? (headings.get(id) ?? "") : "";
      const x = texts.join("\n");
      if (h || x) sections.push({ a: id, h, x });
    }

    pages.push({
      u: page.url,
      t: page.data.title ?? page.url,
      b: crumbs.get(page.url) ?? [],
      s: sections,
    });
  }

  // 按侧栏顺序输出：客户端「逐处跳转」靠这个顺序决定下一个命中在哪一页
  const rank = new Map([...crumbs.keys()].map((u, i) => [u, i]));
  pages.sort((a, b) => (rank.get(a.u) ?? 1e9) - (rank.get(b.u) ?? 1e9));
  return Response.json(pages);
}
