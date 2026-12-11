"use client";

import Link from "fumadocs-core/link";
import { buttonVariants } from "fumadocs-ui/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "fumadocs-ui/components/ui/collapsible";
import {
  SidebarCollapseTrigger,
  SidebarTrigger,
} from "fumadocs-ui/layouts/notebook/slots/sidebar";
import {
  type LinkItemType,
  resolveLinkItems,
} from "fumadocs-ui/layouts/shared";
import { ThemeSwitch } from "fumadocs-ui/layouts/shared/slots/theme-switch";
import { ArrowUpRight, Heart, Menu, PanelLeft } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { type ComponentProps, useState } from "react";
import logo from "@/assets/logo.png";
import { SiteNotice } from "@/components/site-notice";
import { cn } from "@/lib/cn";
import { appName, githubUrl, navLinks } from "@/lib/shared";

/**
 * 站点顶栏。主页布局与文档布局都通过 `slots.header` 使用同一个组件，
 * 桌面端的结构、间距与样式因此天然一致，无需逐条 CSS 对齐。
 *
 * 两种形态的差异只在移动端入口：文档页用侧栏抽屉（内含目录与站点链接），
 * 主页用折叠菜单。文档页另有侧栏折叠按钮，放在标题左侧。
 */
export function HomeNavbar() {
  return <SiteNavbar variant="home" />;
}

export function DocsNavbar() {
  return <SiteNavbar variant="docs" />;
}

function SiteNavbar({ variant }: { variant: "home" | "docs" }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const items = resolveLinkItems({ links: navLinks, githubUrl });
  // 「支持项目」不进主导航，在右侧做成带心形的胶囊按钮，更醒目
  const mainItems = items.filter(
    (item) => item.type !== "icon" && !isSponsor(item),
  );
  const iconItems = items.filter((item) => item.type === "icon");
  const isDocs = variant === "docs";

  return (
    <Collapsible
      open={menuOpen}
      onOpenChange={setMenuOpen}
      render={
        <header
          id="site-navbar"
          data-variant={variant}
          className="sticky z-30 border-b bg-fd-background/80 backdrop-blur-lg"
        >
          <div className="mx-auto flex h-14 w-full max-w-(--fd-layout-width) items-center gap-2 px-4">
            {/* 侧栏展开时折叠按钮在侧栏里（见 SidebarCollapseButton），
                只有折叠后才出现在这里用于重新展开——因此默认状态下
                两个形态的顶栏结构完全相同 */}
            {isDocs && (
              <SidebarCollapseTrigger
                className={cn(
                  buttonVariants({ color: "ghost", size: "icon-sm" }),
                  "-ms-1.5 shrink-0 text-fd-muted-foreground",
                  "max-md:hidden data-[collapsed=false]:hidden",
                )}
              >
                <PanelLeft />
              </SidebarCollapseTrigger>
            )}

            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-2.5 font-semibold whitespace-nowrap"
            >
              <Image
                src={logo}
                alt=""
                width={22}
                height={22}
                className="rounded-[5px]"
              />
              {appName}
            </Link>

            <nav className="flex shrink-0 items-center gap-1 ps-5 whitespace-nowrap max-lg:hidden">
              {mainItems.map((item, i) => (
                <NavbarLink
                  // biome-ignore lint/suspicious/noArrayIndexKey: 静态导航表，顺序固定
                  key={i}
                  item={item}
                  pathname={pathname}
                  className={pillClass}
                />
              ))}
            </nav>

            <div className="ms-auto flex min-w-0 items-center gap-2">
              <SiteNotice />
              <SponsorButton pathname={pathname} className="max-md:hidden" />
              {/* 搜索只在文档页的侧栏顶部（components/sidebar-search.tsx）；
                  主页、下载、更新日志没有可搜的内容，顶栏不放搜索 */}
              <ThemeSwitch className="shrink-0 max-md:hidden" />
              {iconItems.map((item, i) => (
                <NavbarLink
                  // biome-ignore lint/suspicious/noArrayIndexKey: 静态导航表，顺序固定
                  key={i}
                  item={item}
                  pathname={pathname}
                  className={cn(
                    buttonVariants({ color: "ghost", size: "icon-sm" }),
                    "shrink-0 text-fd-muted-foreground max-md:hidden",
                  )}
                />
              ))}
              {isDocs ? (
                <SidebarTrigger
                  className={cn(
                    buttonVariants({ color: "ghost", size: "icon-sm" }),
                    "-me-1.5 shrink-0 p-2 lg:hidden",
                  )}
                >
                  <Menu />
                </SidebarTrigger>
              ) : (
                <CollapsibleTrigger
                  aria-label="切换菜单"
                  className={cn(
                    buttonVariants({ color: "ghost", size: "icon-sm" }),
                    "-me-1.5 shrink-0 p-2 lg:hidden",
                  )}
                >
                  <Menu />
                </CollapsibleTrigger>
              )}
            </div>
          </div>

          {/* 主页移动端菜单；文档页的移动端入口是侧栏抽屉，不用这里 */}
          {!isDocs && (
            <CollapsibleContent className="lg:hidden">
              <div className="mx-auto flex max-w-(--fd-layout-width) flex-col gap-1 px-4 pb-4">
                {mainItems.map((item, i) => (
                  <NavbarLink
                    // biome-ignore lint/suspicious/noArrayIndexKey: 静态导航表，顺序固定
                    key={i}
                    item={item}
                    pathname={pathname}
                    className="rounded-md p-2 hover:bg-fd-accent data-[active=true]:bg-fd-primary/10 data-[active=true]:font-semibold"
                    onClick={() => setMenuOpen(false)}
                  />
                ))}
                <div className="mt-2 flex items-center gap-2 border-t pt-3">
                  <SponsorButton
                    pathname={pathname}
                    onClick={() => setMenuOpen(false)}
                  />
                  <ThemeSwitch />
                  {iconItems.map((item, i) => (
                    <NavbarLink
                      // biome-ignore lint/suspicious/noArrayIndexKey: 静态导航表，顺序固定
                      key={i}
                      item={item}
                      pathname={pathname}
                      className={cn(
                        buttonVariants({ color: "ghost", size: "icon-sm" }),
                        "text-fd-muted-foreground",
                      )}
                    />
                  ))}
                </div>
              </div>
            </CollapsibleContent>
          )}
        </header>
      }
    />
  );
}

/** 主导航项：圆角底色块，选中时浅主色底 + 加粗主色字。 */
const pillClass =
  "rounded-full px-3 py-1.5 hover:bg-fd-accent data-[active=true]:bg-fd-primary/10 data-[active=true]:font-semibold data-[active=true]:text-fd-primary";

function isSponsor(item: LinkItemType): boolean {
  return "url" in item && item.url === "/sponsor";
}

function SponsorButton({
  pathname,
  className,
  onClick,
}: {
  pathname: string;
  className?: string;
  onClick?: () => void;
}) {
  const active = pathname === "/sponsor";
  return (
    <Link
      href="/sponsor"
      onClick={onClick}
      data-active={active}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-fd-accent",
        "data-[active=true]:border-fd-primary/40 data-[active=true]:bg-fd-primary/10 data-[active=true]:text-fd-primary",
        className,
      )}
    >
      <Heart className="size-3.5 fill-current text-rose-500" aria-hidden />
      支持项目
    </Link>
  );
}

function NavbarLink({
  item,
  pathname,
  className,
  ...props
}: ComponentProps<"a"> & { item: LinkItemType; pathname: string }) {
  if (!("url" in item) || !item.url) return null;
  const active = isItemActive(item, pathname);

  return (
    <Link
      href={item.url}
      external={item.external}
      data-active={active}
      aria-label={item.type === "icon" ? item.label : undefined}
      className={cn(
        "text-sm text-fd-muted-foreground transition-colors hover:text-fd-accent-foreground data-[active=true]:text-fd-primary",
        className,
      )}
      {...props}
    >
      {item.type === "icon" ? (
        item.icon
      ) : item.external ? (
        <span className="inline-flex items-center gap-0.5">
          {item.text}
          <ArrowUpRight className="size-3.5 opacity-70" aria-hidden />
        </span>
      ) : (
        item.text
      )}
    </Link>
  );
}

function isItemActive(item: LinkItemType, pathname: string): boolean {
  if (!("url" in item) || !item.url) return false;
  if (item.active === "none" || item.external) return false;
  if (item.active === "nested-url") {
    return pathname === item.url || pathname.startsWith(`${item.url}/`);
  }
  return pathname === item.url;
}
