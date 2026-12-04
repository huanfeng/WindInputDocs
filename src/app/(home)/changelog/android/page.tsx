import { Link2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ReleaseNotes } from "@/components/release-notes";
import { androidChangelog } from "@/lib/android-release";
import { releasesUrl } from "@/lib/shared";

export const metadata: Metadata = {
  title: "Android 版更新记录",
  description: "清风输入法 Android 版各版本的更新内容",
};

export default function AndroidChangelogPage() {
  const entries = androidChangelog();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <h1 className="text-4xl font-black tracking-tight">Android 版更新记录</h1>
      <p className="mt-3 text-fd-muted-foreground">
        Android 版目前是预览版，版本号与电脑版各自独立。电脑版的更新见{" "}
        <Link href="/changelog" className="text-fd-primary hover:underline">
          更新记录
        </Link>
        ；下载见{" "}
        <Link
          href="/download#android"
          className="text-fd-primary hover:underline"
        >
          下载页
        </Link>
        。
      </p>

      <div className="mt-10 flex flex-col">
        {entries.map((r) => {
          const anchor = `v${r.version}`;
          return (
            <section
              key={r.version}
              className="relative border-l pb-10 pl-6 last:pb-0"
            >
              <span
                className="absolute -left-[5px] top-1.5 size-2.5 rounded-full bg-fd-primary"
                aria-hidden
              />
              <div className="flex flex-wrap items-baseline gap-3">
                <h2
                  id={anchor}
                  className="scroll-mt-24 font-mono text-xl font-bold"
                >
                  <a
                    href={`#${anchor}`}
                    className="group inline-flex items-center gap-1.5 transition-colors hover:text-fd-primary"
                    title={`v${r.version} 的直达链接`}
                  >
                    v{r.version}
                    <Link2
                      className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden
                    />
                  </a>
                </h2>
                {r.channel === "preview" && (
                  <span className="rounded-full bg-fd-primary/10 px-2 py-0.5 text-xs font-medium text-fd-primary">
                    预览版
                  </span>
                )}
                {r.date && (
                  <time className="text-sm text-fd-muted-foreground">
                    {r.date}
                  </time>
                )}
              </div>
              {r.notes.length > 0 ? (
                <div className="mt-3">
                  <ReleaseNotes notes={r.notes} />
                </div>
              ) : (
                <p className="mt-3 text-fd-muted-foreground">
                  本次发布未提供更新说明，详见{" "}
                  <a
                    href={releasesUrl}
                    className="text-fd-primary hover:underline"
                  >
                    GitHub Releases
                  </a>
                  。
                </p>
              )}
            </section>
          );
        })}
        {entries.length === 0 && (
          <p className="text-fd-muted-foreground">暂无更新记录。</p>
        )}
      </div>
    </main>
  );
}
