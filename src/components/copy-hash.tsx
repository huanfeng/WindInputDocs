"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/** SHA256 校验值：中间省略显示，点按钮复制全文。 */
export function CopyHash({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fd-muted-foreground">
      <span className="shrink-0">SHA256</span>
      <code className="truncate font-mono" title={hash}>
        {hash.slice(0, 12)}…{hash.slice(-8)}
      </code>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard
            ?.writeText(hash)
            .then(() => setCopied(true))
            .catch(() => {});
        }}
        aria-label="复制 SHA256"
        title={copied ? "已复制" : "复制完整校验值"}
        className="shrink-0 rounded p-1 transition-colors hover:bg-fd-accent hover:text-fd-foreground"
      >
        {copied ? (
          <Check className="size-3.5 text-fd-primary" aria-hidden />
        ) : (
          <Copy className="size-3.5" aria-hidden />
        )}
      </button>
    </span>
  );
}
