import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Element, Root } from "hast";

// Wide tables scroll inside their own box instead of pushing the whole panel sideways.
const COMPONENTS: Components = {
  table: ({ children }) => (
    <div className="md-table" tabIndex={0} role="region" aria-label="Table">
      <table>{children}</table>
    </div>
  ),
};

const BR_TAG = /^<br\s*\/?>$/i;

/**
 * Models write `<br>` for line breaks inside table cells, where markdown has
 * no other way to break a line. Raw HTML stays escaped for safety; this lets
 * just that one tag through as a real line break.
 */
function rehypeLineBreaks() {
  const visit = (node: Root | Element) => {
    node.children = node.children.map((child) => {
      const raw = child as { type: string; value?: string };
      if (raw.type === "raw" && BR_TAG.test(raw.value?.trim() ?? "")) {
        return { type: "element", tagName: "br", properties: {}, children: [] } satisfies Element;
      }
      if (child.type === "element") visit(child);
      return child;
    });
  };
  return (tree: Root) => visit(tree);
}

/** Renders an LLM answer's markdown (headings, lists, bold, tables, code) instead of showing the raw `##`/`**`/`-` syntax as plain text. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={`md${className ? ` ${className}` : ""}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeLineBreaks]} components={COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
