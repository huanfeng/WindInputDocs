import { Bug, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { issuesUrl } from "@/lib/shared";
import { contactEmail } from "@/lib/sponsor";

export const metadata: Metadata = {
  title: "用户服务协议",
  description:
    "清风输入法是开源免费软件。本页说明安装与使用清风输入法时适用的条款：许可证、免责声明、名称与标识、数据与隐私、主题与方案市场。安装程序的「用户服务协议」即指本页。",
};

/**
 * 本页是安装程序里《用户服务协议》链接的落点（WindInput 仓 `config/app.toml`
 * 的 `[app].agreement_url`），也是 winget 清单 `Agreements` 字段引用的权威文本。
 * 改动时要核对：
 * - 许可证事实：WindInput 仓 README「许可证」一节、`LICENSE`、`NOTICE.md`、
 *   `BRANDING.md`。
 *   刻意不在本页写死具体许可证版本与各组件清单：词库可能调整，安卓 / iOS 等
 *   其他平台也可能采用不同的开源协议，具体以各仓库的 LICENSE / NOTICE 为准。
 * - 数据与联网：同目录 `privacy/page.tsx`。
 * - 主题与方案市场：市场站的规则页 https://market.windinput.com/rules
 *   （windinput-cloud 仓）。上架是否审核、争议如何处理以那一页为准，规则改动时同步核对。
 * 本页只做归纳与指引，不得与上述文件相冲突；冲突时以上述文件为准。
 */
const effectiveDate = "2026 年 12 月 23 日";

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="scroll-mt-24 text-xl font-bold">
      {children}
    </h2>
  );
}

const body = "mt-2 text-sm leading-relaxed text-fd-muted-foreground";
const list =
  "mt-4 flex list-inside list-disc flex-col gap-1.5 text-sm leading-relaxed text-fd-muted-foreground";
const link = "text-fd-primary hover:underline";

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <div className="text-center">
        <h1 className="text-4xl font-black tracking-tight">用户服务协议</h1>
        <p className="mt-3 text-sm text-fd-muted-foreground">
          生效日期：{effectiveDate}
        </p>
      </div>

      <p className="mt-10 rounded-lg border bg-fd-card/50 p-5 leading-relaxed">
        清风输入法是
        <strong className="font-semibold">开源、免费</strong>
        的软件，源代码以开源许可证授权。安装、复制或使用它，即表示你接受本页条款。通过{" "}
        <code className="font-mono">--silent</code> 等静默方式（含
        winget）安装，同样视为接受本页条款。如果你不同意，请不要安装或使用。
      </p>

      <section className="mt-14">
        <SectionTitle id="license">1. 许可证</SectionTitle>
        <ul className={list}>
          <li>
            本项目源代码以开源许可证发布，当前主体（电脑版）采用{" "}
            <a
              href="https://www.gnu.org/licenses/gpl-3.0.html"
              className={link}
              target="_blank"
              rel="noopener noreferrer"
            >
              GNU 通用公共许可证第 3 版或更高版本
            </a>
            （GPL-3.0-or-later）。
          </li>
          <li>
            不同平台（如安卓、iOS）、不同组件与不同数据（词库、字体、语言模型等）
            可能采用不同的开源许可证，具体以对应仓库中的 LICENSE 与{" "}
            <a
              href="https://github.com/huanfeng/WindInput/blob/HEAD/NOTICE.md"
              className={link}
              target="_blank"
              rel="noopener noreferrer"
            >
              NOTICE.md
            </a>{" "}
            为准。
          </li>
          <li>
            你可以按所适用的许可证自由使用、研究、修改与分发本软件；许可证有要求的（例如保留版权声明、公开源码），请遵守。
          </li>
          <li>
            电脑版主体的许可证全文见{" "}
            <a
              href="https://github.com/huanfeng/WindInput/blob/HEAD/LICENSE"
              className={link}
              target="_blank"
              rel="noopener noreferrer"
            >
              LICENSE
            </a>
            。本页的归纳与许可证全文不一致时，以许可证全文为准。
          </li>
        </ul>
      </section>

      <section className="mt-14">
        <SectionTitle id="usage">2. 使用</SectionTitle>
        <p className={body}>
          你可以在个人、商业或内部环境中免费使用清风输入法，只需遵守所适用的许可证。我们不对使用设置任何额外的地域、用途或人数限制。
        </p>
      </section>

      <section className="mt-14">
        <SectionTitle id="warranty">3. 无担保与责任限制</SectionTitle>
        <p className={body}>
          本软件按「现状」提供，
          <strong className="font-semibold text-fd-foreground">
            不附带任何明示或默示的担保
          </strong>
          ，包括适销性、特定用途适用性与不侵权。在适用法律允许的最大范围内，贡献者不对因使用或无法使用本软件造成的任何损失负责，包括数据丢失、输入内容错误、与其他软件的冲突等。这与所适用开源许可证中的免责条款一致，以许可证原文为准。
        </p>
        <p className={body}>
          输入法是常驻后台、能接触到你全部输入的软件。请从官方渠道获取安装包，并重要数据自行备份。
        </p>
      </section>

      <section className="mt-14">
        <SectionTitle id="data">4. 数据与隐私</SectionTitle>
        <p className={body}>
          清风输入法不收集、不上传你输入的内容；联网功能均为可选，且默认关闭或需你同意。安装与使用过程中涉及的本地数据、联网场景与删除方法，详见{" "}
          <Link href="/privacy" className={link}>
            隐私政策
          </Link>
          ，该政策是本协议的一部分。
        </p>
      </section>

      <section className="mt-14">
        <SectionTitle id="branding">5. 名称与标识</SectionTitle>
        <p className={body}>
          开源许可证授予的是源代码的权利，不包括使用项目名称与标识的权利。公开发布分支时，请更换名称与
          logo 并注明为非官方分支，详见{" "}
          <a
            href="https://github.com/huanfeng/WindInput/blob/HEAD/BRANDING.md"
            className={link}
            target="_blank"
            rel="noopener noreferrer"
          >
            项目名称与标识使用约定
          </a>
          。
        </p>
      </section>

      <section className="mt-14">
        <SectionTitle id="install">6. 安装与更新</SectionTitle>
        <ul className={list}>
          <li>
            安装程序会把输入法注册到系统，并启动后台服务、设置开机自启；这是输入法正常工作所必需的。
          </li>
          <li>
            升级时若有文件被正在运行的程序占用，安装程序会安排在重启后清理，并以退出码
            3010 提示需要重启。
          </li>
          <li>卸载时可选择是否同时删除用户词库与配置数据；删除后无法恢复。</li>
        </ul>
      </section>

      <section className="mt-14">
        <SectionTitle id="market">7. 主题与方案市场</SectionTitle>
        <p className={body}>
          <a
            href="https://market.windinput.com"
            className={link}
            target="_blank"
            rel="noopener noreferrer"
          >
            清风市场
          </a>
          里的主题与方案由用户上传，权利归各自的作者，使用时请遵守作品标明的授权方式。
        </p>
        <ul className={list}>
          <li>
            市场只提供存储与分发，不审核作品的版权，也不对作品的权利归属作保证。
          </li>
          <li>上传者应确保自己有权发布，并如实标明授权方式与作品来源。</li>
          <li>
            作品有争议时，我们会视情况要求补充署名、转为仅作者自己可见或下架。
          </li>
        </ul>
        <p className={body}>
          发布要求、举报与申诉办法见{" "}
          <a
            href="https://market.windinput.com/rules"
            className={link}
            target="_blank"
            rel="noopener noreferrer"
          >
            市场规则
          </a>
          。
        </p>
      </section>

      <section className="mt-14">
        <SectionTitle id="changes">8. 条款变更与联系</SectionTitle>
        <p className={body}>
          条款变化时，我们会更新本页并修改上方的生效日期。本页源码与修改历史在文档站仓库中公开。
        </p>
        <ul className="mt-4 flex flex-col gap-1.5 rounded-lg border bg-fd-card/50 p-5 text-sm leading-relaxed text-fd-muted-foreground">
          <li className="flex flex-wrap items-center gap-2">
            <Bug className="size-4 shrink-0" aria-hidden />
            问题与建议：
            <Link href={issuesUrl} className={link}>
              GitHub Issues
            </Link>
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <Mail className="size-4 shrink-0" aria-hidden />
            其他事宜：
            <a href={`mailto:${contactEmail}`} className={link}>
              {contactEmail}
            </a>
          </li>
        </ul>
      </section>
    </main>
  );
}
