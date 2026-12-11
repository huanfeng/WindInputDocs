"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/** 一段可复制的命令行：等宽显示，右侧按钮复制全文。 */
export function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <div className="flex items-start gap-2 rounded-lg border bg-fd-muted/50 py-2 ps-3 pe-1.5">
      <pre className="min-w-0 flex-1 overflow-x-auto py-0.5 font-mono text-xs leading-relaxed">
        {command}
      </pre>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard
            ?.writeText(command)
            .then(() => setCopied(true))
            .catch(() => {});
        }}
        aria-label="复制命令"
        title={copied ? "已复制" : "复制命令"}
        className="shrink-0 rounded p-1.5 text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground"
      >
        {copied ? (
          <Check className="size-3.5 text-fd-primary" aria-hidden />
        ) : (
          <Copy className="size-3.5" aria-hidden />
        )}
      </button>
    </div>
  );
}
