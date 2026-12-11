"use client";

import { Camera, Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

// 维护者专用：把某个版本的更新内容截成图片，发到群里、论坛等处。
//
// `?shot=1` 开启并记住，`?shot=0` 关闭；开过之后不带参数也保持开启。只是不对普通访客展示，
// 不是权限控制——截的都是公开内容。与预览模式（?preview=1）分开：预览模式会放出未发布的
// 文档内容，跟截图是两回事。
const SHOT_PARAM = "shot";
const SHOT_KEY = "wi-shot";
/** 截图里不出现的元素（下载链接、页签、指南入口、截图按钮本身） */
export const SHOT_EXCLUDE = "data-shot-exclude";

/** 输出宽度固定，每次截出来大小一致；按 2 倍导出，聊天软件里不糊。 */
const WIDTH = 720;
const SCALE = 2;

export function useShotMode(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search).get(SHOT_PARAM);
      if (p === "1" || p === "0") localStorage.setItem(SHOT_KEY, p);
      setOn(localStorage.getItem(SHOT_KEY) === "1");
    } catch {
      // 存储不可用：不开
    }
  }, []);
  return on;
}

/**
 * 把 article 复制一份放到屏幕外、按固定宽度排版后截图，不动页面上的原件。
 * 截图库只在点按钮时才加载。
 */
async function render(article: HTMLElement): Promise<Blob> {
  const { domToBlob } = await import("modern-screenshot");
  const bg = getComputedStyle(document.body).backgroundColor;

  const box = document.createElement("div");
  Object.assign(box.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${WIDTH}px`,
    padding: "32px 36px 24px",
    boxSizing: "border-box",
    background: bg,
  });
  const copy = article.cloneNode(true) as HTMLElement;
  copy.removeAttribute("hidden");
  for (const el of copy.querySelectorAll(`[${SHOT_EXCLUDE}]`)) el.remove();
  // 「更新内容」区在页签切到指南时是 hidden 的，截图总是截它
  for (const el of copy.querySelectorAll("[data-shot-notes]")) {
    el.removeAttribute("hidden");
  }
  box.append(copy);

  const footer = document.createElement("div");
  footer.textContent = "清风输入法 · windinput.com";
  footer.className =
    "mt-6 border-t pt-3 text-right text-xs text-fd-muted-foreground";
  box.append(footer);

  document.body.append(box);
  try {
    const blob = await domToBlob(box, {
      scale: SCALE,
      backgroundColor: bg,
      type: "image/png",
    });
    if (!blob) throw new Error("截图失败");
    return blob;
  } finally {
    box.remove();
  }
}

function findArticle(id: string): HTMLElement | null {
  return document.getElementById(id)?.closest("article") ?? null;
}

const btn =
  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground disabled:opacity-50";

/**
 * 截图按钮组：下载 PNG（文件名 pc-v0.137.0-beta.1.png / android-v0.6.0-beta.1.png）、复制图片。
 * `headingId` 是版本标题的 id，用来找到所在的 article。
 */
export function ShotButtons({
  headingId,
  fileName,
  className = "",
}: {
  headingId: string;
  fileName: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const canCopy =
    typeof window !== "undefined" &&
    "ClipboardItem" in window &&
    !!navigator.clipboard?.write;

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  async function run(action: "download" | "copy") {
    const article = findArticle(headingId);
    if (!article || busy) return;
    setBusy(true);
    try {
      if (action === "copy") {
        // Safari 要求在用户手势里同步调用 clipboard.write，所以传 Promise 进去
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": render(article) }),
        ]);
        setCopied(true);
      } else {
        const url = URL.createObjectURL(await render(article));
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      console.error("更新说明截图失败", e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span
      {...{ [SHOT_EXCLUDE]: "" }}
      className={`inline-flex gap-1.5 self-center ${className}`}
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => run("download")}
        className={btn}
        title={`下载 ${fileName}`}
      >
        <Camera className="size-3.5" aria-hidden />
        截图
      </button>
      {canCopy && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run("copy")}
          className={btn}
          title="复制图片到剪贴板"
        >
          {copied ? (
            <Check className="size-3.5 text-fd-primary" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          {copied ? "已复制" : "复制"}
        </button>
      )}
    </span>
  );
}
