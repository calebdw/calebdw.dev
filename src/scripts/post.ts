const COPIED_MS = 1600;
const COPY_ICON =
  "M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1";
const DONE_ICON = "M20 6 9 17l-5-5";
const FAIL_ICON = "M18 6 6 18M6 6l12 12";

function initCopy() {
  document.querySelectorAll<HTMLElement>(".code-frame").forEach((frame) => {
    const code = frame.querySelector("pre code");
    if (!code || !navigator.clipboard) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "code-copy";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path /></svg>';
    const path = button.querySelector("path");
    const show = (icon: string, label: string, state = "") => {
      path?.setAttribute("d", icon);
      button.setAttribute("aria-label", label);
      button.title = label;
      button.dataset.state = state;
    };
    show(COPY_ICON, "Copy code");
    let timer = 0;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.textContent ?? "");
        show(DONE_ICON, "Copied", "done");
      } catch {
        show(FAIL_ICON, "Copy failed", "failed");
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => show(COPY_ICON, "Copy code"), COPIED_MS);
    });
    frame.append(button);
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

  const sync = () => {
    const line = window.innerHeight * 0.25;
    const heading = headings.findLast((el) => el.getBoundingClientRect().top <= line);
    const next = heading ? links.get(heading.id) : undefined;
    if (next === current) return;
    current?.removeAttribute("aria-current");
    toc.querySelector("li.is-open")?.classList.remove("is-open");
    current = next;
    if (!current) return;
    current.setAttribute("aria-current", "true");
    const section = current.closest(".toc-list > li");
    section?.classList.add("is-open");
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
  sync();
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
}

export function initPost() {
  initCopy();
  initToc();
}
