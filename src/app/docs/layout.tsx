import { DocsLayout } from "fumadocs-ui/layouts/notebook";
import { SidebarBanner } from "@/components/sidebar-search";
import { DocsNavbar } from "@/components/site-navbar";
import { androidPublic } from "@/lib/android-gate";
import { baseOptions } from "@/lib/layout.shared";
import { getVisiblePageTree } from "@/lib/source";

// 顶栏由 SiteNavbar 接管，与主页共用同一组件；nav.mode='top' 让侧栏让出顶栏行。
export default function Layout({ children }: LayoutProps<"/docs">) {
  const { nav, ...base } = baseOptions();
  return (
    <DocsLayout
      tree={getVisiblePageTree()}
      {...base}
      nav={{ ...nav, mode: "top" }}
      slots={{ header: DocsNavbar }}
      sidebar={{
        banner: <SidebarBanner platforms={androidPublic} />,
        // 平台切换由 SidebarBanner 自己画，不用 fumadocs 的根目录下拉
        tabs: false,
      }}
    >
      {children}
    </DocsLayout>
  );
}
