import type { SatteriProcessorOptions } from "@astrojs/markdown-satteri";

type HastPlugins = NonNullable<SatteriProcessorOptions["hastPlugins"]>;

export const postPlugins: HastPlugins = [
  {
    name: "heading-anchors",
    element: {
      filter: ["h2", "h3"],
      visit(node, ctx) {
        const id = node.properties?.id;
        if (typeof id !== "string" || id === "footnote-label") return;
        ctx.appendChild(node, {
          type: "element",
          tagName: "a",
          properties: {
            className: ["anchor"],
            href: `#${id}`,
            ariaLabel: `Link to ${ctx.textContent(node)}`,
          },
          children: [],
        });
      },
    },
  },
  {
    name: "scrollable-tables",
    element: {
      filter: ["table"],
      visit(node, ctx) {
        ctx.wrapNode(node, {
          type: "element",
          tagName: "div",
          properties: {
            className: ["table-wrap"],
            role: "region",
            ariaLabel: "Table",
            tabIndex: 0,
          },
          children: [],
        });
      },
    },
  },
  {
    name: "code-frames",
    element: {
      filter: ["pre"],
      visit(node, ctx) {
        const lang = node.properties?.dataLanguage;
        ctx.wrapNode(node, {
          type: "element",
          tagName: "figure",
          properties: {
            className: ["code-frame"],
            dataLang: typeof lang === "string" && lang !== "plaintext" ? lang : "text",
          },
          children: [],
        });
      },
    },
  },
  {
    name: "strip-comments",
    comment(node, ctx) {
      ctx.removeNode(node);
    },
    raw(node, ctx) {
      if (/^\s*<!--[\s\S]*-->\s*$/.test(node.value)) ctx.removeNode(node);
    },
  },
];
