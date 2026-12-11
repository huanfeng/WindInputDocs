// 下载页与更新日志页的「选中项写进地址栏」。
//
// 不用 next/navigation 的 useSearchParams：静态导出下它必须包在 Suspense 里，而 Suspense
// 的 fallback 会顶替掉整块静态 HTML——没有 JS 的访客与搜索引擎就只剩一个空壳。这里改为
// 挂载后直接读 location，切换时 replaceState（不进浏览历史，回退键仍然回到上一页）。
// 只能在客户端调用。

export function readParams(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

/** 按给定键改写查询串；值为 null 的键删掉。默认顺带清掉 hash（旧式锚点链接接手后就不再需要）。 */
export function writeParams(
  update: Record<string, string | null>,
  { keepHash = false }: { keepHash?: boolean } = {},
): void {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(update)) {
    if (v === null) url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  if (!keepHash) url.hash = "";
  window.history.replaceState(window.history.state, "", url);
}
