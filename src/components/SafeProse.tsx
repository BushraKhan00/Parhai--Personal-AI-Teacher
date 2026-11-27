import React from 'react';

interface SafeProseProps {
  text: string;
  className?: string;
}

function renderInlineFormatting(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 bg-slate-100 text-slate-800 rounded font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function SafeProse({ text, className = '' }: SafeProseProps) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    if (listOrdered) {
      blocks.push(
        <ol
          key={`${keyPrefix}-ol`}
          className="list-decimal pl-5 space-y-1.5 text-slate-700"
        >
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul
          key={`${keyPrefix}-ul`}
          className="list-disc pl-5 space-y-1.5 text-slate-700"
        >
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`b-${index}`);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);

    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) {
        flushList(`b-${index}`);
      }
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      return;
    }

    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) {
        flushList(`b-${index}`);
      }
      listOrdered = true;
      listItems.push(orderedMatch[1]);
      return;
    }

    flushList(`b-${index}`);

    if (headingMatch) {
      blocks.push(
        <h4
          key={`h-${index}`}
          className="font-semibold text-slate-900 text-[15px] pt-1"
        >
          {renderInlineFormatting(headingMatch[1])}
        </h4>
      );
      return;
    }

    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed text-slate-700">
        {renderInlineFormatting(line)}
      </p>
    );
  });

  flushList('end');

  return <div className={`space-y-2.5 text-[15px] ${className}`}>{blocks}</div>;
}
