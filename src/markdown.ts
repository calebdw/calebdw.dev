import type { SatteriProcessorOptions } from "@astrojs/markdown-satteri";
import type { HastNode } from "satteri";

export const LONG_CODE = 25;

type HastPlugins = NonNullable<SatteriProcessorOptions["hastPlugins"]>;
type Element = Extract<HastNode, { type: "element" }>;

const callouts: Record<string, { label: string; icon: string }> = {
  note: {
    label: "Note",
    icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 16v-4M12 8h.01",
  },
  tip: {
    label: "Tip",
    icon: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4",
  },
  important: {
    label: "Important",
    icon: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM12 7v2M12 13h.01",
  },
  warning: {
    label: "Warning",
    icon: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  },
  caution: {
    label: "Caution",
    icon: "M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86zM12 8v4M12 16h.01",
  },
};

const tableTitle = /^\s*Table:\s+/;
const calloutMarker = /^\s*\[!(\w+)\][^\S\n]*/;

const noteSymbols = ["*", "†", "‡", "§", "‖", "¶"];

const noteSymbol = (index: number) =>
  (noteSymbols[index % noteSymbols.length] ?? "*").repeat(
    Math.floor(index / noteSymbols.length) + 1,
  );

const element = (
  tagName: string,
  properties: Element["properties"],
  children: Element["children"],
): Element => ({ type: "element", tagName, properties, children });

const text = (value: string) => ({ type: "text" as const, value });

const hasClass = (node: Readonly<HastNode>, name: string): node is Element =>
  node.type === "element" &&
  Array.isArray(node.properties.className) &&
  node.properties.className.includes(name);

type NoteRef = { sup: Element; id: string; key: string };

function noteRef(node: Element): NoteRef | undefined {
  const link = node.tagName === "sup" ? node.children[0] : undefined;
  if (link?.type !== "element" || link.properties.dataFootnoteRef === undefined) return;
  return { sup: node, id: String(link.properties.id), key: String(link.properties.href).slice(1) };
}

function withoutBackrefs(nodes: Element["children"]): Element["children"] {
  return nodes
    .filter((node) => node.type !== "element" || node.properties.dataFootnoteBackref === undefined)
    .map((node) =>
      node.type === "element" && node.tagName === "p"
        ? { ...node, children: withoutBackrefs(node.children) }
        : node,
    );
}

const groupByKey = (refs: NoteRef[]) => [...Map.groupBy(refs, (ref) => ref.key)];

export const postPlugins: HastPlugins = [
  {
    name: "table-footnotes",
    before(root, ctx) {
      const tables: { table: Element; refs: NoteRef[] }[] = [];
      const inText: NoteRef[] = [];
      let section: Element | undefined;
      const walk = (nodes: readonly HastNode[], refs: NoteRef[]) => {
        for (const node of nodes) {
          if (node.type !== "element") continue;
          if (node.properties.dataFootnotes !== undefined) {
            section = node;
            continue;
          }
          const ref = noteRef(node);
          if (ref) refs.push(ref);
          else if (node.tagName === "table") {
            const table = { table: node, refs: [] };
            tables.push(table);
            walk(node.children, table.refs);
          } else walk(node.children, refs);
        }
      };
      walk(root.children, inText);
      const list = section?.children.find(
        (child): child is Element => child.type === "element" && child.tagName === "ol",
      );
      const noted = tables.filter(({ refs }) => refs.length > 0);
      if (!section || !list || noted.length === 0) return;

      const items = new Map<string, Element>();
      for (const item of list.children) {
        if (item.type === "element") items.set(String(item.properties.id), item);
      }

      noted.forEach(({ table, refs }, tableIndex) => {
        const notes = groupByKey(refs).map(([key, uses], index) => {
          const symbol = noteSymbol(index);
          const id = `${key}-table-${tableIndex + 1}`;
          for (const use of uses) {
            const link = element(
              "a",
              { href: `#${id}`, id: use.id, dataFootnoteRef: true, ariaDescribedBy: [id] },
              [text(symbol)],
            );
            ctx.replaceNode(use.sup, element("sup", {}, [link]));
          }
          const back = element(
            "a",
            {
              href: `#${uses[0]?.id}`,
              dataFootnoteBackref: true,
              ariaLabel: `Back to reference ${symbol}`,
            },
            [text(symbol)],
          );
          const body = withoutBackrefs(items.get(key)?.children ?? []);
          const lead = body.findIndex((child) => child.type === "element" && child.tagName === "p");
          return element(
            "div",
            { className: ["table-note"], id },
            body.map((child, at) =>
              at === lead && child.type === "element"
                ? { ...child, children: [back, text(" "), ...child.children] }
                : child,
            ),
          );
        });
        ctx.insertAfter(table, element("div", { className: ["table-notes"] }, notes));
      });

      const numbered = groupByKey(inText).flatMap(([key, uses], index) => {
        const item = items.get(key);
        if (!item) return [];
        const number = String(index + 1);
        const backs = uses.flatMap((use, at) => {
          const link = use.sup.children[0];
          if (link?.type === "element") {
            ctx.replaceNode(
              use.sup,
              element("sup", {}, [{ ...link, children: [text(number)] }]),
            );
          }
          return [
            text(" "),
            element(
              "a",
              {
                href: `#${use.id}`,
                dataFootnoteBackref: true,
                ariaLabel: `Back to reference ${number}${at > 0 ? `-${at + 1}` : ""}`,
              },
              [text("↩"), ...(at > 0 ? [element("sup", {}, [text(String(at + 1))])] : [])],
            ),
          ];
        });
        const body = withoutBackrefs(item.children);
        const last = body.findLastIndex((child) => child.type === "element");
        const tail = body[last];
        if (tail?.type === "element" && tail.tagName === "p") {
          body[last] = { ...tail, children: [...tail.children, ...backs] };
        } else body.push(element("p", {}, backs));
        return [{ ...item, children: body }];
      });
      if (numbered.length === 0) ctx.removeNode(section);
      else ctx.setField(list, "children", numbered);
    },
  },
  {
    name: "callouts",
    element: {
      filter: ["blockquote"],
      visit(node) {
        const index = node.children.findIndex((child) => child.type === "element");
        const first = node.children[index];
        if (first?.type !== "element" || first.tagName !== "p") return;
        const lead = first.children[0];
        if (lead?.type !== "text") return;
        const match = lead.value.match(calloutMarker);
        const type = match?.[1]?.toLowerCase() ?? "";
        const callout = Object.hasOwn(callouts, type) ? callouts[type] : undefined;
        if (!match || !callout) return;

        const line = [
          { type: "text" as const, value: lead.value.slice(match[0].length) },
          ...first.children.slice(1),
        ];
        const at = line.findIndex((child) => child.type === "text" && child.value.includes("\n"));
        const title = at === -1 ? line : line.slice(0, at);
        const intro = at === -1 ? [] : line.slice(at + 1);
        const split = line[at];
        if (split?.type === "text") {
          const end = split.value.indexOf("\n");
          title.push({ type: "text", value: split.value.slice(0, end) });
          intro.unshift({ type: "text", value: split.value.slice(end + 1) });
        }
        const titled = title.some((child) => child.type !== "text" || child.value.trim());
        const body = node.children.slice(index + 1);

        return {
          type: "element",
          tagName: "aside",
          properties: { className: ["callout", `callout-${type}`] },
          children: [
            {
              type: "element",
              tagName: "p",
              properties: { className: ["callout-title"] },
              children: [
                {
                  type: "element",
                  tagName: "svg",
                  properties: { viewBox: "0 0 24 24", ariaHidden: "true" },
                  children: [
                    {
                      type: "element",
                      tagName: "path",
                      properties: { d: callout.icon },
                      children: [],
                    },
                  ],
                },
                {
                  type: "element",
                  tagName: "span",
                  properties: {},
                  children: titled ? title : [{ type: "text", value: callout.label }],
                },
              ],
            },
            ...(intro.length > 0
              ? [{ type: "element" as const, tagName: "p", properties: {}, children: intro }]
              : []),
            ...body,
          ],
        };
      },
    },
  },
  {
    name: "quote-citations",
    element: {
      filter: ["blockquote"],
      visit(node, ctx) {
        const last = node.children.findLast((child) => child.type === "element");
        if (last?.type !== "element" || last.tagName !== "p") return;
        const at = last.children.findLastIndex(
          (child, index) =>
            child.type === "text" && (index === 0 ? /(^|\n)\s*[—–]\s*\S?/ : /\n\s*[—–]\s*\S?/).test(child.value),
        );
        const text = last.children[at];
        if (text?.type !== "text") return;
        const start = Math.max(text.value.lastIndexOf("\n—"), text.value.lastIndexOf("\n–"));
        const before = start === -1 ? "" : text.value.slice(0, start);
        const source = text.value.slice(start + 1).replace(/^\s*[—–]\s*/, "");
        const quote = [
          ...last.children.slice(0, at),
          ...(before ? [{ type: "text" as const, value: before }] : []),
        ];
        const footer = {
          type: "element" as const,
          tagName: "footer",
          properties: {},
          children: [{ type: "text" as const, value: source }, ...last.children.slice(at + 1)],
        };
        ctx.replaceNode(
          last,
          quote.length > 0
            ? [{ type: "element", tagName: "p", properties: {}, children: quote }, footer]
            : footer,
        );
      },
    },
  },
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
        const siblings = ctx.parent(node).children;
        const index = ctx.indexOf(node) ?? 0;
        const visible = (child: (typeof siblings)[number]) =>
          child.type !== "text" || child.value.trim() !== "";
        const above = siblings.slice(0, index).findLast(visible);
        const lead =
          above?.type === "element" && above.tagName === "p" ? above.children[0] : undefined;
        const title =
          above?.type === "element" && lead?.type === "text" && tableTitle.test(lead.value)
            ? above
            : undefined;
        const wrap = {
          type: "element" as const,
          tagName: "div",
          properties: {
            className: ["table-wrap"],
            role: "region",
            ariaLabel: title ? ctx.textContent(title).replace(tableTitle, "") : "Table",
            tabIndex: 0,
          },
          children: [],
        };
        const below = siblings.slice(index + 1).find(visible);
        const notes = below && hasClass(below, "table-notes") ? below : undefined;
        if (!title && !notes) {
          ctx.wrapNode(node, wrap);
          return;
        }
        if (title) ctx.replaceNode(title, []);
        if (notes) ctx.replaceNode(notes, []);
        ctx.replaceNode(node, {
          type: "element",
          tagName: "figure",
          properties: { className: ["table-figure"] },
          children: [
            ...(title && lead?.type === "text"
              ? [
                  {
                    type: "element" as const,
                    tagName: "figcaption",
                    properties: {},
                    children: [
                      { type: "text" as const, value: lead.value.replace(tableTitle, "") },
                      ...title.children.slice(1),
                    ],
                  },
                ]
              : []),
            { ...wrap, children: [node] },
            ...(notes ? [notes] : []),
          ],
        });
      },
    },
  },
  {
    name: "long-inline-code",
    element: {
      filter: ["code"],
      visit(node, ctx) {
        const parent = ctx.parent(node);
        if (parent.type === "element" && parent.tagName === "pre") return;
        if (ctx.textContent(node).length <= LONG_CODE) return;
        ctx.setProperty(node, "className", ["code-long"]);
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
