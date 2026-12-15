import { Fragment, createElement, type ReactNode } from "react";

function renderInline(value: string, prefix: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  return value.split(pattern).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${prefix}-${index}`}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={`${prefix}-${index}`}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={`${prefix}-${index}`}>{part.slice(1, -1)}</code>;
    return <Fragment key={`${prefix}-${index}`}>{part}</Fragment>;
  });
}

export function MarkdownContent({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return <div className="markdown-content">
    {blocks.map((block, index) => {
      const heading = /^(#{1,3})\s+(.+)$/.exec(block);
      if (heading) return createElement(`h${heading[1]!.length + 1}`, { key: index }, renderInline(heading[2]!, `heading-${index}`));
      if (block.split("\n").every((line) => /^-\s+/.test(line))) return <ul key={index}>{block.split("\n").map((line, lineIndex) => <li key={lineIndex}>{renderInline(line.replace(/^-\s+/, ""), `list-${index}-${lineIndex}`)}</li>)}</ul>;
      if (block.startsWith("> ")) return <blockquote key={index}>{renderInline(block.slice(2), `quote-${index}`)}</blockquote>;
      return <p key={index}>{block.split("\n").map((line, lineIndex) => <Fragment key={lineIndex}>{lineIndex > 0 && <br />}{renderInline(line, `paragraph-${index}-${lineIndex}`)}</Fragment>)}</p>;
    })}
  </div>;
}
