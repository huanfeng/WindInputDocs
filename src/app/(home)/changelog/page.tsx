import type { Metadata } from "next";
import Link from "next/link";
import {
  ChangelogBrowser,
  type ChangelogPlatformData,
  type VersionPanel,
} from "@/components/changelog-browser";
import { ReleaseNotes } from "@/components/release-notes";
import { FeatureLink } from "@/components/since-links";
import { androidPublic } from "@/lib/android-gate";
import { androidChangelog } from "@/lib/android-release";
import { betaReleases } from "@/lib/beta-releases";
import { panelKey } from "@/lib/changelog-key";
import { isFirstOfMinor, type ReleaseEntry, releases } from "@/lib/releases";
import { isPrerelease } from "@/lib/semver";
import { releasesUrl } from "@/lib/shared";
import { areaRank, getSinceLinks, type SinceEntry } from "@/lib/since-index";

export const metadata: Metadata = {
  title: "更新日志",
  description: "清风输入法电脑版与 Android 版各版本的更新内容与新功能说明",
};

const androidReleasesUrl =
  "https://github.com/huanfeng/WindInputAndroid/releases";

/** 同一版本内按文档分区归拢：一次十几条平铺开，看不出哪些是同一块的设置。 */
function groupByArea(entries: SinceEntry[]): Array<[string, SinceEntry[]]> {
  const groups = new Map<string, SinceEntry[]>();
  for (const entry of entries) {
    const key = entry.area || "其他";
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  // 按导航顺序排，各版本的分组顺序才一致
  return [...groups].sort(([a], [b]) => areaRank(a) - areaRank(b));
}

function Notes({
  entry,
  fallbackUrl,
}: {
  entry: ReleaseEntry;
  fallbackUrl: string;
}) {
  // 同步脚本在 Release 未填更新说明时也会写入版本条目，notes 可能为空
  if (entry.notes.length === 0) {
    return (
      <p className="text-fd-muted-foreground">
        本次发布未提供更新说明，详见{" "}
        <a href={fallbackUrl} className="text-fd-primary hover:underline">
          GitHub Releases
        </a>
        。
      </p>
    );
  }
  return <ReleaseNotes notes={entry.notes} />;
}

/** 新功能指南：文档里 `<Since>` 标到这一版的小节，按分区列出（原 /whats-new 的内容）。 */
function Guide({ entries }: { entries: SinceEntry[] }) {
  return (
    <div>
      <p className="text-sm text-fd-muted-foreground">
        这一版新增的功能，点进去就是它的设置说明。
      </p>
      <div className="mt-4 flex flex-col gap-4">
        {groupByArea(entries).map(([area, items]) => (
          <div key={area}>
            <p className="text-xs font-medium text-fd-muted-foreground">
              {area}
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-2">
              {items.map((entry) => (
                <li key={entry.url}>
                  <FeatureLink entry={entry} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ChangelogPage() {
  const panels: Record<string, VersionPanel> = {};

  // 电脑版：测试版（比正式版新的）在上，正式版历史在下。
  // 新功能指南只挂在每个 minor 的首发版上：补丁版只是修它，挂两处会重复列一遍。
  // 测试版不挂——它的功能文档还按未发布处理（藏起来），列出来也点不开。
  const desktop: ChangelogPlatformData = {
    id: "desktop",
    label: "电脑版",
    versions: [...betaReleases, ...releases].map((r) => {
      const beta = isPrerelease(r.version);
      const guide =
        !beta && isFirstOfMinor(r.version) ? getSinceLinks(r.version) : [];
      panels[panelKey("desktop", r.version)] = {
        notes: (
          <Notes entry={r} fallbackUrl={`${releasesUrl}/tag/v${r.version}`} />
        ),
        guide: guide.length > 0 ? <Guide entries={guide} /> : null,
      };
      return {
        version: r.version,
        date: r.date,
        beta,
        guideCount: guide.length,
      };
    }),
  };

  const android: ChangelogPlatformData = {
    id: "android",
    label: "Android 版",
    versions: androidChangelog().map((r) => {
      panels[panelKey("android", r.version)] = {
        notes: (
          <Notes
            entry={r}
            fallbackUrl={`${androidReleasesUrl}/tag/v${r.version}`}
          />
        ),
        guide: null,
      };
      return {
        version: r.version,
        date: r.date,
        // 0.5.x 不带后缀但按预览版发布（channel: preview），同样归测试版
        beta: isPrerelease(r.version) || r.channel === "preview",
        guideCount: 0,
      };
    }),
  };

  // 安卓对外开关关闭时不给平台页签（lib/android-gate.ts）
  const platforms = [
    desktop,
    ...(androidPublic && android.versions.length > 0 ? [android] : []),
  ];

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
      <h1 className="text-center text-2xl font-bold tracking-tight">
        更新日志
      </h1>
      <p className="mt-2 text-center text-sm text-fd-muted-foreground">
        每个版本改了什么、新功能去哪设置。安装包见{" "}
        <Link href="/download" className="text-fd-primary hover:underline">
          下载页
        </Link>
        ；更早的版本见{" "}
        <a href={releasesUrl} className="text-fd-primary hover:underline">
          GitHub Releases
        </a>
        。
      </p>
      <ChangelogBrowser platforms={platforms} panels={panels} />
    </main>
  );
}
