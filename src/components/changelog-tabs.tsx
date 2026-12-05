import Link from "next/link";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/changelog", label: "电脑版", key: "desktop" },
  { href: "/changelog/android", label: "Android 版", key: "android" },
] as const;

/** 更新记录页顶部的平台切换：各平台版本号独立，分成两个静态页，链接可直接分享。 */
export function ChangelogTabs({ current }: { current: "desktop" | "android" }) {
  return (
    <nav aria-label="平台" className="mt-6 flex gap-1 border-b">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
            t.key === current
              ? "border-fd-primary text-fd-primary"
              : "border-transparent text-fd-muted-foreground hover:text-fd-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
