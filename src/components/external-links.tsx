"use client";

import { useEffect } from "react";

// 安装包等文件直链：在当前页触发下载即可，开新标签只会闪一个空白页
const DOWNLOAD_HOSTS = new Set(["dl.windinput.com"]);

/**
 * 站外链接一律在新标签打开。
 *
 * 用事件委托而不是逐个给 <a> 加 target：文档正文是 MDX 渲染的，外链散落在几百个页面里，
 * 委托一处就全站生效，以后新写的链接也不用记得加。点击的捕获阶段改写 target，
 * 浏览器随后的默认跳转就按新标签走；中键、Ctrl+点击本来就开新标签，不受影响。
 */
export function ExternalLinksInNewTab() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target) return;
      if (!/^https?:$/.test(a.protocol)) return;
      if (a.origin === window.location.origin) return;
      if (DOWNLOAD_HOSTS.has(a.hostname) || a.hasAttribute("download")) return;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
