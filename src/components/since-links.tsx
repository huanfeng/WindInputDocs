import Link from "next/link";
import type { SinceEntry } from "@/lib/since-index";

/**
 * 一条新功能的入口。更新日志的「新功能指南」页签用它。
 */
export function FeatureLink({ entry }: { entry: SinceEntry }) {
  return (
    <Link
      href={entry.url}
      className="inline-flex rounded-full border px-2.5 py-1 text-xs text-fd-muted-foreground transition-colors hover:border-fd-primary/40 hover:bg-fd-primary/10 hover:text-fd-primary"
    >
      {entry.title}
    </Link>
  );
}
