import Link from "next/link";

/**
 * 旧地址的跳转页（静态导出没有服务端重定向）。
 *
 * 正文里的内联脚本在解析到这里时就执行，不等水合；旧式 `#v0.5.3` 锚点转成 `v=0.5.3`
 * 参数带过去。没有 JS 时靠 meta refresh 兜底——延迟 1 秒，免得它抢在脚本前面把锚点丢掉。
 */
export function LegacyRedirect({ to, title }: { to: string; title: string }) {
  const script = `(function(){var u=${JSON.stringify(to)};var m=location.hash.match(/^#v(.+)$/);if(m)u+=(u.indexOf("?")<0?"?":"&")+"v="+encodeURIComponent(decodeURIComponent(m[1]));location.replace(u);})();`;
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <meta httpEquiv="refresh" content={`1; url=${to}`} />
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: 常量脚本，只做跳转 */}
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <p className="text-fd-muted-foreground">
        本页已并入
        <Link href={to} className="text-fd-primary hover:underline">
          {title}
        </Link>
        ，正在跳转…
      </p>
    </main>
  );
}
