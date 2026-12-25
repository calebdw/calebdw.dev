import { copyText } from "@/scripts/clipboard";
import { straightQuotes } from "@/text";

type Entry = {
  id: string;
  label: string;
  hint: string;
  href: string;
  hay?: string;
  page?: boolean;
};

const LEADER_MS = 700;
const MAX_RESULTS = 50;
const SNIPPET_BEFORE = 32;
const SNIPPET_LENGTH = 140;

const readList = (id: string) =>
  JSON.parse(document.getElementById(id)?.textContent ?? "[]") as Entry[];

const pathOf = (href: string) => href.replace(/\/$/, "") || "/";

const hide = (el: Element | null, on = true) => {
  if (el instanceof HTMLElement) el.hidden = on;
};

const isOpen = (el: Element | null) => el instanceof HTMLElement && !el.hidden;

export function initPalette() {
  const root = document.getElementById("palette");
  const help = document.getElementById("help");
  const health = document.getElementById("health");
  const input = document.getElementById("palette-input");
  const list = document.getElementById("palette-list");
  const status = document.querySelector("[data-statusline]");
  const modeEl = status?.querySelector(".mode");
  const label = document.getElementById("palette-label");
  const commands = readList("palette-commands");
  const hits = readList("palette-hits");
  const buffers = readList("palette-buffers");

  if (
    !(root instanceof HTMLElement) ||
    !(input instanceof HTMLInputElement) ||
    !(list instanceof HTMLElement)
  ) {
    return;
  }

  let index = 0;
  let mode: "cmd" | "search" = "cmd";
  let shown: Entry[] = [];
  let terms: string[] = [];
  let searching = false;
  let ownsHistory = false;
  let content: Entry[] = [];
  let loading: Promise<void> | undefined;
  let pendingY = false;
  let pendingG = false;
  let pendingZ = false;
  let count = 0;

  const entryKey = "entry-ref";
  if (sessionStorage.getItem(entryKey) === null) {
    let from = "";
    try {
      if (document.referrer) {
        const ref = new URL(document.referrer);
        if (ref.origin !== window.location.origin) from = document.referrer;
      }
    } catch {
      from = "";
    }
    sessionStorage.setItem(entryKey, from);
  }

  const clearPending = () => {
    pendingY = false;
    pendingG = false;
    pendingZ = false;
    count = 0;
  };

  const arm = (which: "y" | "g" | "z") => {
    pendingY = which === "y";
    pendingG = which === "g";
    pendingZ = which === "z";
    window.setTimeout(() => {
      if (which === "y") pendingY = false;
      if (which === "g") pendingG = false;
      if (which === "z") pendingZ = false;
    }, LEADER_MS);
  };

  const takeCount = () => {
    const n = count;
    count = 0;
    return n;
  };

  const bang = () => /!$/.test(input.value.trim());

  const fuzzy = (query: string, text: string) => {
    const q = query.toLowerCase();
    const t = text.toLowerCase();
    if (!q) return 1;
    const direct = t.indexOf(q);
    if (direct !== -1) {
      return 800 - direct + (direct === 0 ? 80 : 0) + (t.length === q.length ? 40 : 0);
    }
    let ti = 0;
    let score = 0;
    let run = 0;
    for (const ch of q) {
      const at = t.indexOf(ch, ti);
      if (at === -1) return null;
      run = at === ti ? run + 1 : 0;
      score += 8 + run * 18;
      if (at === 0 || /[\s\-_/.:]/.test(t[at - 1] ?? "")) score += 24;
      ti = at + 1;
    }
    return score - ti * 0.15;
  };

  const rank = (pool: Entry[], query: string) => {
    const needle = query.replace(/^:/, "").replace(/!$/, "").toLowerCase();
    return pool
      .map((entry) => {
        const score = fuzzy(query, `${entry.label} ${entry.hint} ${entry.hay ?? ""}`);
        if (score === null) return null;
        const name = entry.label.replace(/^:/, "").toLowerCase();
        let boost = score;
        if (entry.id === needle || name === needle) boost += 4000;
        else if (name.startsWith(needle)) boost += 800;
        if (entry.id === "h" && needle && "help".startsWith(needle)) boost += 5000;
        if (entry.id === "checkhealth" && needle && "checkhealth".startsWith(needle)) boost += 3500;
        return { entry, score: boost };
      })
      .filter((row) => row !== null)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.entry);
  };

  const find = (query: string) => {
    if (!query) return hits;
    const phrase = query.toLowerCase();
    const seen = new Set<string>();
    const matches = [...hits, ...content]
      .map((entry) => {
        const name = straightQuotes(entry.label).toLowerCase();
        const hay = (entry.hay ?? "").toLowerCase();
        const text = `${name} ${straightQuotes(entry.hint).toLowerCase()} ${hay}`;
        if (!terms.every((term) => text.includes(term))) return null;
        let score = 0;
        if (name === phrase) score += 1000;
        if (name.startsWith(phrase)) score += 400;
        if (name.includes(phrase)) score += 200;
        if (hay.includes(phrase)) score += 50;
        score += terms.filter((term) => name.includes(term)).length * 40;
        return { entry, score };
      })
      .filter((row) => row !== null)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.entry)
      .filter((entry) => !seen.has(entry.href) && seen.add(entry.href));
    if (matches.length === 0) {
      return hits
        .map((entry) => ({ entry, score: fuzzy(query, entry.label) }))
        .filter((row) => row.score !== null)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .map((row) => row.entry);
    }
    const specific = new Set(
      matches.filter((entry) => !entry.page).map((entry) => pathOf(entry.href.split("#")[0] ?? "")),
    );
    return matches
      .filter((entry) => !entry.page || !specific.has(pathOf(entry.href)))
      .slice(0, MAX_RESULTS);
  };

  const snippet = (entry: Entry) => {
    const text = entry.hay ?? "";
    const lower = text.toLowerCase();
    const name = straightQuotes(entry.label).toLowerCase();
    const missing = terms.filter((term) => !name.includes(term));
    const spots = (missing.length > 0 ? missing : content.includes(entry) ? terms : [])
      .map((term) => lower.indexOf(term))
      .filter((at) => at !== -1);
    if (spots.length === 0) return null;
    const at = Math.min(...spots);
    const from = at <= SNIPPET_BEFORE ? 0 : text.lastIndexOf(" ", at - SNIPPET_BEFORE) + 1;
    const start = at - from > SNIPPET_BEFORE * 2 ? at : from;
    const to = Math.min(text.length, start + SNIPPET_LENGTH);
    const part = text.slice(start, to);
    const el = document.createElement("small");
    el.className = "palette-snippet";
    if (start > 0) el.append("…");
    const pattern = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    part.split(new RegExp(`(${pattern})`, "gi")).forEach((piece, i) => {
      if (i % 2 === 0) {
        el.append(piece);
        return;
      }
      const mark = document.createElement("mark");
      mark.textContent = piece;
      el.append(mark);
    });
    if (to < text.length) el.append("…");
    return el;
  };

  const paint = () => {
    list.replaceChildren();
    shown.forEach((entry, i) => {
      const row = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-item";
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", i === index ? "true" : "false");
      btn.tabIndex = -1;
      btn.dataset.href = entry.href;
      const hint = document.createElement("span");
      hint.textContent = entry.hint;
      btn.append(entry.label, hint);
      const excerpt = searching ? snippet(entry) : null;
      if (excerpt) btn.append(excerpt);
      btn.addEventListener("click", () => go(entry));
      row.append(btn);
      list.append(row);
      if (i === index) btn.scrollIntoView({ block: "nearest" });
    });
  };

  const move = (delta: number) => {
    const n = Math.max(shown.length, 1);
    index = (index + delta + n) % n;
    paint();
  };

  const rot13 = (value: string) =>
    value.replace(/[a-z]/gi, (ch) => {
      const base = ch <= "Z" ? 65 : 97;
      return String.fromCharCode(base + ((ch.charCodeAt(0) - base + 13) % 26));
    });

  const lineH = () => {
    const main = document.getElementById("content");
    const lh = parseFloat(getComputedStyle(main ?? document.body).lineHeight);
    return Number.isFinite(lh) && lh > 0 ? lh : 24;
  };

  const lineCount = () => Math.max(1, Math.round(document.documentElement.scrollHeight / lineH()));

  const gotoLine = (n: number) => {
    const lines = lineCount();
    window.scrollTo(0, (Math.min(Math.max(1, n), lines) - 1) * lineH());
  };

  const maxY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const rot13Page = () => {
    const skip = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT"]);
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const el = node.parentElement;
        if (!el || skip.has(el.tagName) || el.closest("script, style, textarea, input, select")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes: Text[] = [];
    for (let node = walk.nextNode(); node; node = walk.nextNode()) nodes.push(node as Text);
    for (const node of nodes) node.nodeValue = rot13(node.nodeValue ?? "");
    document.documentElement.classList.toggle("is-rot13");
  };

  const file = status instanceof HTMLElement ? (status.dataset.file ?? "file") : "file";
  const toasts = document.getElementById("notify");

  const selected = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return "";
    return sel.toString();
  };

  const setMode = (name: "NORMAL" | "INSERT" | "VISUAL") => {
    status?.classList.toggle("is-insert", name === "INSERT");
    status?.classList.toggle("is-visual", name === "VISUAL");
    if (!modeEl) return;
    const rest = document.createElement("span");
    rest.className = "hide-sm";
    rest.textContent = name.slice(1);
    modeEl.replaceChildren(name.slice(0, 1), rest);
  };

  const syncVisual = () => {
    if (!root.hidden) return;
    setMode(selected() ? "VISUAL" : "NORMAL");
  };

  const close = () => {
    root.hidden = true;
    syncVisual();
  };

  const notify = (msg: string, err = false) => {
    if (!(toasts instanceof HTMLElement)) return;
    const item = document.createElement("div");
    item.className = err ? "notify-item is-err" : "notify-item";
    item.setAttribute("role", err ? "alert" : "status");
    const title = document.createElement("p");
    title.className = "notify-title";
    title.textContent = err ? "ERROR" : "INFO";
    const body = document.createElement("p");
    body.className = "notify-msg";
    body.textContent = msg;
    item.append(title, body);
    toasts.prepend(item);
    window.setTimeout(() => item.remove(), 2800);
  };

  const flashMid = (msg: string, err = false) => {
    close();
    notify(msg, err);
  };

  const fileInfo = () => {
    const lines = lineCount();
    const cur = Math.min(lines, Math.max(1, Math.round(window.scrollY / lineH()) + 1));
    const max = maxY();
    const pct = max <= 0 ? 100 : Math.min(100, Math.round((window.scrollY / max) * 100));
    flashMid(`"${file}" line ${cur} of ${lines} --${pct}%--`);
  };

  const write = (force = false) => {
    flashMid(
      force
        ? "E166: Can't open linked file for writing"
        : "E45: 'readonly' option is set (add ! to override)",
      true,
    );
    return false;
  };

  const visit = (href: string) => {
    if (ownsHistory) {
      ownsHistory = false;
      window.location.replace(href);
    } else {
      window.location.assign(href);
    }
  };

  const quit = () => {
    close();
    const from = sessionStorage.getItem(entryKey);
    if (from) {
      visit(from);
      return;
    }
    const steps = ownsHistory ? 2 : 1;
    if (window.history.length > steps) {
      ownsHistory = false;
      window.history.go(-steps);
    }
  };

  const yankText = async (text: string, msg: string) => {
    try {
      await copyText(text);
    } catch {
      /* ignore */
    }
    flashMid(msg);
  };

  const yank = () => yankText(window.location.href, `"${file}" yanked`);

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    if (touch && navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await copyText(url);
      notify(touch ? "Link copied" : "Link copied. Next time, try yy");
    } catch {
      notify("Couldn't copy the link", true);
    }
  };

  const yankSelection = async () => {
    const text = selected();
    if (!text) return false;
    window.getSelection()?.removeAllRanges();
    setMode("NORMAL");
    const lines = text.split("\n").length;
    await yankText(text, lines > 1 ? `${lines} lines yanked` : "yanked");
    return true;
  };

  const cmdArg = (value: string, names: string[]) => {
    const body = value.replace(/^:/, "");
    const match = body.match(new RegExp(`^(${names.join("|")})(?:\\s+|$)(.*)$`, "i"));
    return match ? match[2] : null;
  };

  const pageLinks = (): Entry[] => {
    const seen = new Set<string>();
    const out: Entry[] = [];
    document.querySelectorAll("a[href]").forEach((node, i) => {
      if (!(node instanceof HTMLAnchorElement)) return;
      if (node.closest("#palette, #help, #health")) return;
      const href = node.href;
      if (!href || href.startsWith("javascript:")) return;
      if (seen.has(href)) return;
      seen.add(href);
      const text =
        node.getAttribute("aria-label") ||
        node.getAttribute("title") ||
        node.textContent?.replace(/\s+/g, " ").trim() ||
        href;
      let hint = href;
      try {
        const url = new URL(href);
        hint =
          url.protocol === "mailto:"
            ? "email"
            : url.origin === window.location.origin
              ? url.pathname + url.hash
              : url.hostname.replace(/^www\./, "");
      } catch {
        hint = href;
      }
      out.push({
        id: `gx-${i}`,
        label: text,
        hint,
        href,
        hay: `${text} ${href} gx`,
      });
    });
    return out;
  };

  const search = (value: string) => {
    const query = straightQuotes(value);
    terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    searching = true;
    shown = find(query);
    loadContent();
  };

  const filter = () => {
    const q = input.value.trim();
    searching = false;
    if (mode === "cmd") {
      const spaced = /\s/.test(input.value);
      const fileArg = cmdArg(q, ["e", "edit"]);
      const grepArg = cmdArg(q, ["grep", "vimgrep"]);
      if (grepArg !== null && (grepArg.length > 0 || spaced)) {
        search(grepArg);
      } else if (fileArg !== null && (fileArg.length > 0 || spaced)) {
        shown = rank(buffers, fileArg);
      } else {
        const social = cmdArg(q, ["gx"]);
        shown =
          social !== null && (social.length > 0 || spaced)
            ? rank(pageLinks(), social)
            : rank(commands, q.replace(/!$/, ""));
      }
    } else {
      search(q);
    }
    index = 0;
    paint();
  };

  const loadContent = () => {
    loading ??= fetch("/search.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.statusText))))
      .then((entries: Entry[]) => {
        content = entries;
        if (!root.hidden && searching) filter();
      })
      .catch(() => {
        loading = undefined;
        notify("Couldn't load page contents, searching titles only", true);
      });
  };

  const killWord = () => {
    const from = input.selectionStart ?? 0;
    const to = input.selectionEnd ?? 0;
    if (from !== to) {
      input.value = `${input.value.slice(0, from)}${input.value.slice(to)}`;
      input.setSelectionRange(from, from);
    } else {
      let i = from;
      while (i > 0 && /\s/.test(input.value[i - 1] ?? "")) i -= 1;
      while (i > 0 && /\S/.test(input.value[i - 1] ?? "")) i -= 1;
      input.value = `${input.value.slice(0, i)}${input.value.slice(from)}`;
      input.setSelectionRange(i, i);
    }
    filter();
  };

  const closeOverlays = () => {
    hide(help);
    hide(health);
  };

  const closeAll = () => {
    if (!root.hidden) close();
    closeOverlays();
  };

  const syncHistory = () => {
    const active = !root.hidden || isOpen(help) || isOpen(health);
    if (active === ownsHistory) return;
    ownsHistory = active;
    if (active) window.history.pushState(null, "");
    else window.history.back();
  };

  const openHelp = () => {
    close();
    hide(health);
    help?.classList.remove("is-full");
    hide(help, false);
  };

  const fillHealth = () => {
    if (!(health instanceof HTMLElement)) return;
    const flip = document.documentElement.classList.contains("is-rot13");
    const put = (key: string, value: string) => {
      const node = health.querySelector(`[data-health="${key}"]`);
      if (node) node.textContent = flip ? rot13(value) : value;
    };
    put("viewport", `${window.innerWidth}×${window.innerHeight}`);
    put("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "—");
    put("lang", navigator.language || "—");
    put("ua", navigator.userAgent || "—");
    void fetch("/cdn-cgi/trace")
      .then((res) => (res.ok ? res.text() : Promise.reject()))
      .then((body) => {
        const map = Object.fromEntries(
          body
            .trim()
            .split("\n")
            .map((line) => {
              const at = line.indexOf("=");
              return at === -1 ? [line, ""] : [line.slice(0, at), line.slice(at + 1)];
            }),
        );
        const ip = map.ip ?? "—";
        const colo = map.colo ? ` (${map.colo})` : "";
        put("ip", `${ip}${colo}`);
      })
      .catch(() => {
        put("ip", "—");
      });
  };

  const openHealth = () => {
    close();
    hide(help);
    hide(health, false);
    fillHealth();
  };

  const open = (next: "cmd" | "search") => {
    mode = next;
    closeOverlays();
    root.hidden = false;
    setMode("INSERT");
    if (label) label.textContent = next === "cmd" ? "command" : "search";
    input.placeholder = next === "cmd" ? ": command" : "/ search…";
    input.value = "";
    filter();
    input.focus();
  };

  const nextTab = (dir: number) => {
    const tabs = buffers.map((item) => item.href);
    const here = pathOf(window.location.pathname);
    let at = tabs.findIndex((href) => {
      const tab = pathOf(href);
      return here === tab || (tab !== "/" && here.startsWith(`${tab}/`));
    });
    if (at === -1) at = 0;
    window.location.assign(tabs[(at + dir + tabs.length) % tabs.length]);
  };

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    const actions: Record<string, () => void> = {
      e: () => {
        input.value = ":e ";
        filter();
      },
      grep: () => {
        input.value = ":grep ";
        filter();
      },
      gx: () => {
        input.value = ":gx ";
        filter();
      },
      h: () => openHelp(),
      checkhealth: () => openHealth(),
      rot13: () => {
        close();
        rot13Page();
      },
      w: () => {
        write(bang());
      },
      y: () => {
        void yank();
      },
      q: () => quit(),
      wq: () => {
        if (write(bang())) quit();
      },
    };
    const action = actions[entry.id] ?? actions[entry.href.replace(/^#/, "")];
    if (action) {
      action();
      return;
    }
    if (!entry.href) return;
    close();
    const next = new URL(entry.href, window.location.origin);
    const here = pathOf(window.location.pathname);
    const there = pathOf(next.pathname);
    if (there === here && next.hash) {
      const el = document.getElementById(decodeURIComponent(next.hash.slice(1)));
      if (el) {
        el.scrollIntoView({ block: "start" });
        const url = `${next.pathname}${next.hash}`;
        if (ownsHistory) window.history.replaceState(null, "", url);
        else window.history.pushState(null, "", url);
        ownsHistory = false;
        return;
      }
    }
    visit(entry.href);
  };

  const typingIn = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT");

  const onOverlay = (event: KeyboardEvent) => {
    if (event.key === "Shift") return;
    const afterG = pendingG;
    clearPending();
    if (!typingIn(event.target) && !event.ctrlKey && !event.metaKey) {
      if (event.key === "g") {
        event.preventDefault();
        arm("g");
        return;
      }
      if (event.key === "?" && afterG) {
        event.preventDefault();
        rot13Page();
        return;
      }
    }
    if (event.key === "Escape" || (!typingIn(event.target) && event.key === "q")) {
      event.preventDefault();
      closeOverlays();
    } else if (!typingIn(event.target) && event.key === ":") {
      event.preventDefault();
      open("cmd");
    } else if (!typingIn(event.target) && event.key === "/") {
      event.preventDefault();
      open("search");
    }
  };

  const onNormal = (event: KeyboardEvent) => {
    if (typingIn(event.target)) return;
    const ctrl = event.ctrlKey && !event.metaKey;
    const meta = event.metaKey;

    if (event.key === "Escape") {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        event.preventDefault();
        sel.removeAllRanges();
        setMode("NORMAL");
      }
      clearPending();
      return;
    }

    if (/^[1-9]$/.test(event.key) || (event.key === "0" && count > 0)) {
      event.preventDefault();
      count = Math.min(999, count * 10 + Number(event.key));
      return;
    }

    if (event.key === ":" || (event.key === "k" && (meta || ctrl))) {
      event.preventDefault();
      clearPending();
      open("cmd");
      return;
    }
    if (event.key === "/") {
      event.preventDefault();
      clearPending();
      open("search");
      return;
    }
    if (event.key === "y") {
      event.preventDefault();
      pendingG = false;
      pendingZ = false;
      count = 0;
      if (selected()) {
        pendingY = false;
        void yankSelection();
        return;
      }
      if (pendingY) {
        pendingY = false;
        void yank();
      } else {
        arm("y");
      }
      return;
    }
    if (event.key === "g") {
      event.preventDefault();
      pendingY = false;
      pendingZ = false;
      if (ctrl) {
        pendingG = false;
        count = 0;
        fileInfo();
      } else if (pendingG) {
        pendingG = false;
        const n = takeCount();
        if (n) gotoLine(n);
        else window.scrollTo(0, 0);
      } else {
        arm("g");
      }
      return;
    }
    if (event.key === "G") {
      event.preventDefault();
      pendingY = false;
      pendingG = false;
      pendingZ = false;
      const n = takeCount();
      if (n) gotoLine(n);
      else window.scrollTo(0, document.documentElement.scrollHeight);
      return;
    }
    if (event.key === "Z") {
      event.preventDefault();
      pendingY = false;
      pendingG = false;
      count = 0;
      if (pendingZ) {
        pendingZ = false;
        if (write(false)) quit();
      } else {
        arm("z");
      }
      return;
    }
    if (event.key === "Q" && pendingZ) {
      event.preventDefault();
      pendingZ = false;
      quit();
      return;
    }
    if (event.key === "?" && pendingG) {
      event.preventDefault();
      pendingG = false;
      count = 0;
      rot13Page();
      return;
    }
    if (event.key === "?") {
      event.preventDefault();
      clearPending();
      openHelp();
      return;
    }
    if (event.key === "x" && pendingG) {
      event.preventDefault();
      pendingG = false;
      count = 0;
      open("cmd");
      input.value = ":gx ";
      filter();
      return;
    }
    if (event.key === "Shift" || event.key === "Control" || event.key === "Alt" || event.key === "Meta") {
      return;
    }
    if (pendingG && (event.key === "t" || event.key === "T")) {
      event.preventDefault();
      pendingG = false;
      count = 0;
      nextTab(event.key === "T" ? -1 : 1);
      return;
    }
    if (!ctrl && !meta && (event.key === "H" || event.key === "M" || event.key === "L")) {
      event.preventDefault();
      clearPending();
      const y = event.key === "H" ? 0 : event.key === "L" ? maxY() : maxY() / 2;
      window.scrollTo(0, y);
      return;
    }
    if (!ctrl && !meta && (event.key === "j" || event.key === "k")) {
      event.preventDefault();
      pendingY = false;
      pendingG = false;
      pendingZ = false;
      const n = takeCount() || 1;
      const step = Math.max(48, Math.round(window.innerHeight * 0.12));
      window.scrollBy(0, (event.key === "j" ? step : -step) * n);
      return;
    }
    if (ctrl && (event.key === "d" || event.key === "u")) {
      event.preventDefault();
      pendingY = false;
      pendingG = false;
      pendingZ = false;
      const n = takeCount() || 1;
      const half = Math.round(window.innerHeight / 2);
      window.scrollBy(0, (event.key === "d" ? half : -half) * n);
      return;
    }
    clearPending();
  };

  const onInsert = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const ctrl = event.ctrlKey && !event.metaKey;
    if (
      (ctrl && event.key.toLowerCase() === "w") ||
      ((ctrl || event.altKey) && event.key === "Backspace")
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      killWord();
      return;
    }
    if (
      event.key === "ArrowDown" ||
      (event.key === "Tab" && !event.shiftKey) ||
      (ctrl && (event.key === "n" || event.key === "j"))
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      move(1);
    } else if (
      event.key === "ArrowUp" ||
      (event.key === "Tab" && event.shiftKey) ||
      (ctrl && event.key === "k")
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      move(-1);
    } else if (event.key === "Enter" || (ctrl && event.key === "y")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (mode === "cmd" && !shown[index]) {
        if (searching) {
          flashMid(`E480: No match: ${terms.join(" ")}`, true);
          return;
        }
        const typed =
          input.value.trim().replace(/^:/, "").replace(/!$/, "").split(/\s/)[0] ?? "";
        if (typed) {
          flashMid(`E492: Not an editor command: ${typed}`, true);
          return;
        }
      }
      go(shown[index]);
    }
  };

  document.addEventListener(
    "keydown",
    (event) => {
      if (isOpen(help) || isOpen(health)) {
        onOverlay(event);
        return;
      }
      if (root.hidden) {
        onNormal(event);
        return;
      }
      onInsert(event);
    },
    true,
  );

  document.addEventListener("selectionchange", syncVisual);

  const overlays = new MutationObserver(syncHistory);
  for (const el of [root, help, health]) {
    if (el) overlays.observe(el, { attributeFilter: ["hidden"] });
  }
  window.addEventListener("popstate", () => {
    if (!ownsHistory) return;
    ownsHistory = false;
    closeAll();
  });

  document.querySelectorAll("[data-close-overlay]").forEach((el) => {
    el.addEventListener("click", closeAll);
  });
  help?.querySelector("[data-help-more]")?.addEventListener("click", () => {
    help.classList.add("is-full");
  });
  document.querySelectorAll("[data-share]").forEach((el) => {
    el.addEventListener("click", () => void share());
  });
  document.querySelectorAll("[data-open-cmd]").forEach((el) => {
    el.addEventListener("click", () => open("cmd"));
  });
  document.querySelectorAll("[data-open-search]").forEach((el) => {
    el.addEventListener("click", () => open("search"));
  });
  document.querySelectorAll("[data-open-help]").forEach((el) => {
    el.addEventListener("click", openHelp);
  });
  input.addEventListener("input", filter);
  root.addEventListener("click", (event) => {
    if (event.target === root) close();
  });
  help?.addEventListener("click", (event) => {
    if (event.target === help) hide(help);
  });
  health?.addEventListener("click", (event) => {
    if (event.target === health) hide(health);
  });
}
