"use client";

import { ArrowDownToLine } from "lucide-react";
import { useEffect, useState } from "react";
import { statsUrl } from "@/lib/releases";

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * 累计下载量徽章，放在下载页标题旁。数据来自下载网关 Worker 的 /api/stats。
 * 纯客户端拉取：静态导出没有服务端，计数是实时变化的，不能在构建期定值。
 *
 * 显示的是**站内 + GitHub 合并**后的总数。项目的安装包有两条分发路径，只报站内会
 * 系统性低估——便携版只发布在 GitHub 上，站内计数恒为 0。
 *
 * 数据到达前不占位、到达后原位淡入；请求失败（Worker 未部署等）时什么都不显示。
 */
export function DownloadStats({ className = "" }: { className?: string }) {
  const [total, setTotal] = useState<number | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetch(statsUrl, { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { total?: unknown }) => {
        if (typeof data?.total === "number") setTotal(data.total);
      })
      .catch(() => {});
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (total === null) return;
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, [total]);

  if (total === null) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border bg-fd-card/50 px-3 py-1 text-xs text-fd-muted-foreground transition-opacity duration-500 ${
        shown ? "opacity-100" : "opacity-0"
      } ${className}`}
    >
      <ArrowDownToLine className="size-3.5 text-fd-primary" aria-hidden />
      累计下载
      <span className="font-semibold text-fd-foreground">{fmt(total)}</span>
    </span>
  );
}
