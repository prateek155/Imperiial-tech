"use client";

import { useRef } from "react";

const toolbar = [
  { label: "Bold", prefix: "**", suffix: "**" },
  { label: "Italic", prefix: "*", suffix: "*" },
  { label: "Heading", prefix: "## ", suffix: "" },
  { label: "List item", prefix: "- ", suffix: "" },
  { label: "Quote", prefix: "> ", suffix: "" },
];

export function MarkdownEditor({ name, value, onChange }: { name: string; value: string; onChange(value: string): void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  function insert(prefix: string, suffix: string) {
    const element = input.current;
    if (!element) return;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const selected = value.slice(start, end) || "text";
    const changed = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    onChange(changed);
    requestAnimationFrame(() => {
      element.focus();
      const selectionStart = start + prefix.length;
      element.setSelectionRange(selectionStart, selectionStart + selected.length);
    });
  }
  return <div className="cms-markdown-editor">
    <div className="cms-editor-toolbar" aria-label="Text formatting">
      {toolbar.map((item) => <button key={item.label} onClick={() => insert(item.prefix, item.suffix)} type="button">{item.label}</button>)}
    </div>
    <textarea ref={input} id={name} name={name} value={value} onChange={(event) => onChange(event.target.value)} rows={14} maxLength={100000} aria-label="Article content in Markdown" />
    <small>Markdown formatting is supported for headings, bold, italic, lists and quotes. HTML is treated as plain text.</small>
  </div>;
}
