"use client";

import { Clipboard, Download } from "lucide-react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  return (
    <button
      type="button"
      className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
      }}
    >
      <Clipboard className="h-4 w-4" aria-hidden="true" />
      {label}
    </button>
  );
}

export function MarkdownDownloadButton({
  filename,
  markdown,
}: {
  filename: string;
  markdown: string;
}) {
  return (
    <button
      type="button"
      className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50"
      onClick={() => {
        const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
      }}
    >
      <Download className="h-4 w-4" aria-hidden="true" />
      Download Markdown
    </button>
  );
}
