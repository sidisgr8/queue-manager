import { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface AccordionItemData {
  id: string;
  question: string;
  answer: string;
}

/**
 * Accessible disclosure accordion (adapted from 21st.dev minimal accordion pattern).
 */
export function Accordion({
  items,
  theme = "light",
  className = "",
}: {
  items: AccordionItemData[];
  theme?: "light" | "dark";
  className?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  const borderCls = theme === "dark" ? "divide-dark-line border-dark-line" : "divide-line border-line";
  const qCls = theme === "dark" ? "text-dark-ink hover:text-white" : "text-ink hover:text-accent";
  const aCls = theme === "dark" ? "text-dark-muted" : "text-ink-muted";
  const iconCls = theme === "dark" ? "text-dark-muted" : "text-ink-subtle";

  return (
    <div className={`divide-y border-y ${borderCls} ${className}`}>
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className={`flex w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium transition-colors cursor-pointer ${qCls}`}
            >
              <span>{item.question}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform duration-200 ${iconCls} ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {isOpen && (
              <div className={`pb-4 pr-8 text-sm leading-relaxed ${aCls}`}>{item.answer}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
