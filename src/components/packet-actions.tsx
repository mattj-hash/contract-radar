"use client";

import { useState } from "react";
import { Clipboard, Download } from "lucide-react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  return (
    <button
      type="button"
      className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50"
      onClick={async () => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
          } else if (!copyWithSelection(text)) {
            throw new Error("Clipboard copy is unavailable.");
          }
          setCopyState("copied");
        } catch {
          setCopyState(copyWithSelection(text) ? "copied" : "failed");
        }
      }}
      aria-live="polite"
    >
      <Clipboard className="h-4 w-4" aria-hidden="true" />
      {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : label}
    </button>
  );
}

function copyWithSelection(text: string) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  return copied;
}

export function MarkdownDownloadLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50"
    >
      <Download className="h-4 w-4" aria-hidden="true" />
      Download Markdown
    </a>
  );
}
