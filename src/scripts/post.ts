import { copyText } from "@/scripts/clipboard";

const COPIED_MS = 1600;
const COPY_ICON =
  "M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1";
const DONE_ICON = "M20 6 9 17l-5-5";
const FAIL_ICON = "M18 6 6 18M6 6l12 12";

function inlineMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").replace(/\s+/g, " ").replace(/([\\|*_`])/g, "\\$1");
  }
  if (!(node instanceof HTMLElement)) return "";
  if (node.tagName === "CODE") {
    return `\`${(node.textContent ?? "").replace(/\|/g, "\\|")}\``;
  }
  const inner = [...node.childNodes].map(inlineMarkdown).join("");
  switch (node.tagName) {
    case "STRONG":
      return `**${inner}**`;
    case "EM":
      return `*${inner}*`;
    case "DEL":
      return `~~${inner}~~`;
    case "KBD":
      return `<kbd>${inner}</kbd>`;
    case "A":
      if (node.matches("[data-footnote-ref], [data-footnote-backref]")) return inner;
      return `[${inner}](${(node as HTMLAnchorElement).href})`;
    case "BR":
      return "<br>";
    default:
      return inner;
  }
}

function tableMarkdown(table: HTMLTableElement) {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const [head, ...body] = [...table.rows].map((row) => [...row.cells]);
  if (!head) return "";
  const rule = head.map((cell) => {
    const align = cell.style.textAlign || cell.getAttribute("align");
    if (align === "right") return "---:";
    if (align === "center") return ":---:";
    return "---";
  });
  const text = (cells: HTMLTableCellElement[]) => cells.map((cell) => inlineMarkdown(cell).trim());
  return [line(text(head)), line(rule), ...body.map((cells) => line(text(cells)))].join("\n");
}

function addCopy(frame: Element, name: string, read: () => string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy";
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path /></svg>';
  const path = button.querySelector("path");
  const show = (icon: string, label: string, state = "") => {
    path?.setAttribute("d", icon);
    button.setAttribute("aria-label", label);
    button.title = label;
    button.dataset.state = state;
  };
  show(COPY_ICON, name);
  let timer = 0;
  button.addEventListener("click", async () => {
    try {
      await copyText(read());
      show(DONE_ICON, "Copied", "done");
    } catch {
      show(FAIL_ICON, "Copy failed", "failed");
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => show(COPY_ICON, name), COPIED_MS);
  });
  frame.append(button);
}

function initCopy() {
  document.querySelectorAll(".code-frame").forEach((frame) => {
    const code = frame.querySelector("pre code");
    if (code) addCopy(frame, "Copy code", () => code.textContent ?? "");
  });
  document.querySelectorAll(".table-wrap").forEach((wrap) => {
    const table = wrap.querySelector("table");
    if (!table) return;
    const frame = document.createElement("div");
    frame.className = "table-frame";
    wrap.replaceWith(frame);
    frame.append(wrap);
    const title = frame.parentElement?.querySelector(":scope > figcaption");
    addCopy(frame, "Copy table as Markdown", () => {
      const heading = title ? `**${title.textContent?.trim()}**\n\n` : "";
      const notes = [...(frame.parentElement?.querySelectorAll(".table-note") ?? [])].map(
        (note) => `\n\n${inlineMarkdown(note).trim()}`,
      );
      return heading + tableMarkdown(table) + notes.join("");
    });
  });
}

function initToc() {
  const toc = document.querySelector<HTMLElement>(".post-toc");
  if (!toc) return;
  const links = new Map<string, HTMLAnchorElement>();
  toc.querySelectorAll<HTMLAnchorElement>("a").forEach((link) => {
    links.set(decodeURIComponent(link.hash.slice(1)), link);
  });
  const headings = [...document.querySelectorAll<HTMLElement>(".post-body :is(h2, h3)[id]")];
  let current: HTMLAnchorElement | undefined;
  let active: Element | null = null;
  const pinned = new Set<Element>();

  const setOpen = (section: Element, open: boolean) => {
    section.classList.toggle("is-open", open);
    section.querySelector(".toc-toggle")?.setAttribute("aria-expanded", String(open));
  };

  toc.querySelectorAll(".toc-toggle").forEach((button) => {
    const section = button.closest("li");
    if (!section) return;
    button.addEventListener("click", () => {
      const open = !section.classList.contains("is-open");
      if (open) pinned.add(section);
      else pinned.delete(section);
      setOpen(section, open);
    });
  });

  const fit = () => {
    toc.classList.add("is-full");
    if (toc.scrollHeight > toc.clientHeight) toc.classList.remove("is-full");
  };

  const sync = () => {
    const line = window.innerHeight * 0.25;
    const heading = headings.findLast((el) => el.getBoundingClientRect().top <= line);
    const next = heading ? links.get(heading.id) : undefined;
    if (next === current) return;
    current?.removeAttribute("aria-current");
    current = next;
    const section = current?.closest(".toc-list > li") ?? null;
    if (section !== active) {
      if (active && !pinned.has(active)) setOpen(active, false);
      if (section) setOpen(section, true);
      active = section;
    }
    if (!current) return;
    current.setAttribute("aria-current", "true");
    const top = current.offsetTop;
    if (top < toc.scrollTop + 40 || top > toc.scrollTop + toc.clientHeight - 80) {
      toc.scrollTop = top - toc.clientHeight / 2;
    }
  };

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      sync();
    });
  };
  fit();
  sync();
  void document.fonts.ready.then(fit);
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", () => {
    fit();
    queue();
  });
}

export function initPost() {
  initCopy();
  initToc();
}
