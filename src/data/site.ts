import { type Tag, tagText } from "@/data/tags";
import { plainText } from "@/text";

export const site = {
  name: "Caleb White",
  handle: "calebdw",
  title: "Caleb White",
  description:
    "Mechanical turned software engineer in Dallas. PHP, Rust, Lua, C. Language tools, version control, and open source.",
  url: "https://calebdw.dev",
  email: "cdwhite3@pm.me",
  location: "Dallas, TX",
  tagline: "Mechanical turned software engineer. Neovim user (btw).",
  gpg: {
    href: "/calebdw.asc",
    fingerprint: "9998 1A64 9E1C A829 A335  E774 93ED E5A0 C788 BC38",
  },
};

export const languages = [
  "PHP",
  "Rust",
  "TypeScript",
  "Lua",
  "C",
  "Python",
  "Shell",
  "Scheme",
  "Fortran",
] as const;

export const socials = [
  { id: "x", label: "X", href: "https://x.com/calebdw" },
  { id: "github", label: "GitHub", href: "https://github.com/calebdw" },
  { id: "sponsors", label: "Sponsors", href: "https://github.com/sponsors/calebdw" },
  { id: "gitlab", label: "GitLab", href: "https://gitlab.com/calebdw" },
  { id: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/in/caleb-white3" },
  { id: "email", label: "Email", href: "mailto:cdwhite3@pm.me" },
] as const;

export const nav = [
  { id: "home", label: "home", file: "init.lua", href: "/" },
  { id: "about", label: "about", file: "about.txt", href: "/about" },
  { id: "projects", label: "projects", file: "projects.md", href: "/projects" },
  { id: "uses", label: "uses", file: "uses.toml", href: "/uses" },
  { id: "writing", label: "writing", file: "writing.rss", href: "/writing" },
  { id: "cv", label: "cv", file: "cv.tex", href: "/cv" },
] as const;

type KitItem =
  | { key: string; parts: readonly { label: string; href?: string }[] }
  | { key: string; value: string; href?: string; mark?: "latex" };

type KitGroup = {
  section: string;
  items: readonly KitItem[];
};

export const kit: readonly KitGroup[] = [
  {
    section: "system",
    items: [
      {
        key: "os",
        parts: [
          { label: "Arch Linux", href: "https://archlinux.org" },
          { label: "Omarchy", href: "https://omarchy.org" },
        ],
      },
      { key: "wm", value: "Hyprland", href: "https://hypr.land" },
    ],
  },
  {
    section: "term",
    items: [
      { key: "terminal", value: "Ghostty", href: "https://ghostty.org" },
      {
        key: "shell",
        parts: [
          { label: "fish", href: "https://fishshell.com" },
          { label: "vi keys" },
          { label: "starship", href: "https://starship.rs" },
          { label: "atuin", href: "https://atuin.sh" },
        ],
      },
    ],
  },
  {
    section: "editor",
    items: [
      { key: "app", value: "Neovim (btw)", href: "https://neovim.io" },
      { key: "theme", value: "Tokyo Night", href: "https://github.com/folke/tokyonight.nvim" },
      { key: "font", value: "JetBrainsMono Nerd Font", href: "https://www.nerdfonts.com" },
      { key: "lsp", value: "PHPantom", href: "https://github.com/PHPantom-dev/phpantom_lsp" },
      { key: "typeset", value: "LaTeX", href: "https://www.latex-project.org", mark: "latex" },
    ],
  },
  {
    section: "dev",
    items: [
      {
        key: "vcs",
        parts: [
          { label: "jj", href: "https://jj-vcs.github.io/jj" },
          { label: "git", href: "https://git-scm.com" },
        ],
      },
      {
        key: "runtimes",
        parts: [
          { label: "PHP" },
          { label: "Rust" },
          { label: "Node" },
          { label: "Python" },
        ],
      },
      { key: "harness", value: "OpenCode", href: "https://opencode.ai" },
      { key: "agent", value: "Grok", href: "https://x.ai" },
      { key: "devops", value: "Ansible", href: "https://www.ansible.com" },
    ],
  },
  {
    section: "desk",
    items: [
      {
        key: "keyboard",
        parts: [
          { label: "Corne (ZMK)", href: "https://github.com/calebdw/corne-wireless-view-zmk-config" },
          { label: "Engram", href: "https://sunaku.github.io/engram-keyboard-layout.html" },
        ],
      },
      { key: "mouse", value: "Evoluent VerticalMouse", href: "https://evoluent.com" },
      { key: "browser", value: "Brave", href: "https://brave.com" },
      { key: "mail", value: "aerc", href: "https://aerc-mail.org" },
      { key: "slides", value: "presenterm", href: "https://github.com/mfontanini/presenterm" },
      { key: "cloud", value: "Proton", href: "https://proton.me" },
      {
        key: "auth",
        parts: [
          { label: "YubiKey", href: "https://www.yubico.com" },
          { label: "GPG", href: "https://gnupg.org" },
          { label: "FIDO2", href: "https://fidoalliance.org/fido2" },
        ],
      },
    ],
  },
];

type Package = {
  name: string;
  href: string;
  blurb: string;
  tags: readonly string[];
  stars?: number;
  homepage?: string;
};

export const packages: Package[] = [
  {
    name: "phpstan-laravel",
    href: "https://github.com/calebdw/phpstan-laravel",
    blurb: "Teaches PHPStan about Laravel's magic.",
    tags: ["php", "phpstan", "laravel"],
    stars: 9,
    homepage: "https://phpstan-laravel.dev",
  },
  {
    name: "laravel-sql-entities",
    href: "https://github.com/calebdw/laravel-sql-entities",
    blurb: "Manage views, functions, procedures, and triggers in Laravel.",
    tags: ["laravel", "sql"],
    stars: 49,
  },
  {
    name: "PHPantom",
    href: "https://github.com/PHPantom-dev/phpantom_lsp",
    blurb: "Fast PHP language server in Rust, including Laravel support.",
    tags: ["rust", "php", "lsp"],
  },
  {
    name: "tree-sitter-php",
    href: "https://github.com/tree-sitter/tree-sitter-php",
    blurb: "Tree-sitter grammar for PHP.",
    tags: ["c", "javascript", "php"],
  },
  {
    name: "rector-laravel",
    href: "https://github.com/driftingly/rector-laravel",
    blurb: "Rector rules for Laravel.",
    tags: ["php", "rector", "laravel"],
  },
  {
    name: "larastan-livewire",
    href: "https://github.com/calebdw/larastan-livewire",
    blurb: "Larastan / PHPStan extension for Livewire.",
    tags: ["php", "phpstan", "livewire"],
    stars: 61,
  },
  {
    name: "pg-schema-parser",
    href: "https://github.com/calebdw/pg-schema-parser",
    blurb: "Parse a PostgreSQL schema out of plain-text pg_dump output.",
    tags: ["postgres", "php"],
    stars: 0,
  },
  {
    name: "tree-sitter-blade",
    href: "https://github.com/EmranMR/tree-sitter-blade",
    blurb: "Tree-sitter grammar for Laravel Blade.",
    tags: ["javascript", "blade"],
  },
  {
    name: "laraflake",
    href: "https://github.com/calebdw/laraflake",
    blurb: "X/Twitter Snowflake identifiers for Laravel.",
    tags: ["laravel", "ids"],
    stars: 9,
  },
  {
    name: "fakerstan",
    href: "https://github.com/calebdw/fakerstan",
    blurb: "PHPStan extension for Faker.",
    tags: ["phpstan", "faker"],
    stars: 3,
  },
] as const;

export const contributions = [
  {
    name: "jj",
    href: "https://github.com/jj-vcs/jj/pulls?q=is%3Apr+author%3Acalebdw+is%3Aclosed",
    blurb: "The version control I actually use.",
    tags: ["rust", "vcs"],
  },
  {
    name: "Laravel",
    href: "https://github.com/laravel/framework/pulls?q=is%3Amerged+is%3Apr+author%3Acalebdw",
    blurb: "Framework features and fixes.",
    tags: ["php", "laravel"],
  },
  {
    name: "PHPStan",
    href: "https://github.com/phpstan/phpstan-src/pulls?q=is%3Apr+author%3Acalebdw+is%3Amerged",
    blurb: "Core type inference, extension APIs, and analyzer correctness.",
    tags: ["php"],
  },
  {
    name: "Rector",
    href: "https://github.com/rectorphp/rector-src/pulls?q=is%3Apr+author%3Acalebdw+is%3Amerged",
    blurb: "Automated refactors for PHP.",
    tags: ["php"],
  },
  {
    name: "Neovim",
    href: "https://github.com/neovim/neovim/commits/master/?author=calebdw",
    blurb: "The one true editor.",
    tags: ["lua", "c"],
  },
  {
    name: "nvim-treesitter",
    href: "https://github.com/nvim-treesitter/nvim-treesitter/pulls?q=is%3Apr+author%3Acalebdw+is%3Aclosed",
    blurb: "PHP and Blade parsing, highlighting, indentation, and language injections.",
    tags: ["lua", "query"],
  },
  {
    name: "git",
    href: "https://github.com/git/git/commits/master/?author=calebdw",
    blurb: "Relative worktrees, landed through the mailing list.",
    tags: ["c", "vcs"],
  },
  {
    name: "GitLab",
    href: "https://gitlab.com/gitlab-org/gitlab/-/commits/master?author=calebdw",
    blurb: "Issue auto-close for merge commits from non-default branches.",
    tags: ["ruby", "rails"],
  },
] as const;

export const rfcs = [
  {
    name: "Pipe Assignment Operator",
    href: "https://wiki.php.net/rfc/pipe_assignment_operator",
    venue: "PHP",
    status: "declined",
    dates: "2026",
  },
] as const;

export const jobs = [
  {
    org: "Eagle Metal Products",
    loc: "Dallas, TX · Remote",
    roles: [
      {
        title: "Software Technical Lead",
        dates: "2025–present",
        points: [
          "Shape technical direction for the internal Laravel/Postgres ERP that runs plant operations, translating business priorities into architecture decisions and a delivery roadmap.",
          "Lead technical delivery through design and code reviews, implementation guidance, and mentorship; review and merge the majority of the team's changes.",
          "Serve as the primary owner of release readiness and production deployments for the ERP.",
          "Partner with stakeholders to uncover root causes, translate operational needs into maintainable software, and automate repetitive workflows.",
        ],
      },
      {
        title: "Senior Software Engineer",
        dates: "2025",
        points: [
          "Led initiatives across the production ERP to improve runtime performance, data correctness, and code reuse.",
          "Reduced Laravel boot time from ~600ms to ~30ms, removed ~200ms from request runtime, and doubled CI test throughput.",
          "Converted the codebase to CarbonImmutable and Postgres timestamptz (microsecond precision), eliminating a class of mutation and timezone bugs.",
          "Developed open-source and internal Laravel packages that standardized shared behavior and reduced duplicate implementation across applications.",
        ],
      },
      {
        title: "Software Engineer",
        dates: "2022–2025",
        points: [
          "Delivered ERP capabilities supporting plant production, maintenance, inventory, shipping, and customer support.",
          "Introduced PHPStan and brought a 15–20-year-old codebase to level 5 compliance, identifying type errors before production.",
          "Designed CI/CD pipelines that reduced runtime by ~75% through parallel DAG stages and test execution; administered Docker development environments and on-prem production servers.",
        ],
      },
    ],
  },
  {
    org: "Sandia National Laboratories",
    loc: "Albuquerque, NM · Remote",
    roles: [
      {
        title: "R&D Mechanical Engineer",
        dates: "2020–2022",
        points: [
          "Served as Principal Investigator for OSD JFTP and LDRD programs, leading interdisciplinary research and advising staff and management across an annual portfolio exceeding $1.3M.",
          "Secured ~$1.1M for two new OSD JFTP projects: a sub-scale ballistic water-impact test method and micro-bead encapsulation for shock-hardened electronics.",
          "Led mechanical design and analysis for the department's portfolio of hypersonic, embedded fuzing, and electronic safe-and-arm systems.",
        ],
      },
      {
        title: "R&D Mechanical Engineering Intern",
        dates: "2017–2020",
        points: [],
      },
    ],
  },
  {
    org: "Walgreens",
    loc: "Albuquerque, NM",
    roles: [
      { title: "Shift Lead", dates: "2017", points: [] },
      { title: "Certified Pharmacy Technician", dates: "2016–2017", points: [] },
      { title: "Customer Service Associate", dates: "2015–2016", points: [] },
    ],
  },
  {
    org: "Double Horseshoe Ranch",
    loc: "Sylvester, TX",
    roles: [{ title: "Ranch Hand", dates: "2013–2015", points: [] }],
  },
  {
    org: "24 Ranch",
    loc: "Sylvester, TX",
    roles: [{ title: "Ranch Hand", dates: "2013–2015", points: [] }],
  },
] as const;

export const education = [
  {
    org: "University of New Mexico",
    loc: "Albuquerque, NM",
    cred: "M.S. Mechanical Engineering",
    dates: "2019–2020",
    note: "Distinction. GPA 4.2. Thesis on gaseous hydrodynamic mixing models.",
  },
  {
    org: "University of New Mexico",
    loc: "Albuquerque, NM",
    cred: "B.S. Mechanical Engineering, minor in Mathematics",
    dates: "2015–2019",
    note: "summa cum laude. GPA 4.0.",
  },
] as const;

export const awards = [
  {
    name: "DOE Secretary's Achievement Award",
    dates: "2021",
    note: "Flight Experiment 2 Design and Test Team",
  },
  { name: "Carter Endowed Scholar", dates: "2018–2020" },
  { name: "National Science Foundation Scholar", dates: "2018–2019" },
] as const;

export const licenses = [
  { name: "Engineer in Training (EIT)", dates: "2020" },
  { name: "ASME Y14.5-2009 GD&T Technologist", dates: "2020" },
  { name: "PTCB Certified Pharmacy Technician (CPhT)", dates: "2017–present" },
  { name: "Licensed Amateur Radio Operator (Extra Class)", dates: "2011–present" },
] as const;

export const papers = [
  {
    title: "Ultra-High-g Ballistic Impact into Water Targets",
    venue: "SAND2022-11959C · 16th Hypervelocity Impact Symposium",
    dates: "2022",
    href: "https://www.osti.gov/biblio/2004534",
  },
  {
    title: "Extreme Environment Testing via Ballistically Fired Water Impact with Dialable Effects",
    venue: "SAND2022-6156C · 65th NDIA Fuze Conference",
    dates: "2022",
    href: "https://www.osti.gov/biblio/2003188",
  },
  {
    title: "Investigation of mixing law efficacy for gaseous hydrodynamic simulations",
    venue: "Journal of Thermophysics and Heat Transfer",
    dates: "2021",
    href: "https://doi.org/10.2514/1.T6027",
  },
  {
    title: "Effects of Orientation & Boundary Condition on Encapsulated Electronics",
    venue: "SAND2021-5442C · 64th NDIA Fuze Conference",
    dates: "2021",
    href: "https://www.osti.gov/biblio/1866908",
  },
  {
    title: "Intro to Drawings and Geometric Dimensioning & Tolerancing (GD&T)",
    venue: "SAND2021-15161PE · Presentation",
    dates: "2021",
    href: "https://www.osti.gov/biblio/1908764",
  },
  {
    title: "Investigation of Enabling Technologies for an Ultra-High-G Recoverable Data Recorder",
    venue: "Sandia National Laboratories",
    dates: "2021",
  },
  {
    title: "Preliminary Testing for an Ultra High-G Recoverable Data Recorder",
    venue: "Sandia National Laboratories",
    dates: "2021",
  },
  {
    title: "Qualitative Investigation of Gaseous Hydrodynamic Mixing Model Efficacy and Associated Sensitivity",
    venue: "M.S. thesis · University of New Mexico",
    dates: "2020",
    href: "https://digitalrepository.unm.edu/me_etds/182",
  },
  {
    title: "Dual G-Switch Algorithm for Embedded Layer and Void Detection",
    venue: "Sandia National Laboratories",
    dates: "2020",
  },
] as const;

export const articles = [
  {
    title: "Introducing Safe and Progressive Strict Type Adoption Rule",
    description:
      "Guest post for Rector. A rule that only adds `declare(strict_types=1)` to files that are already type-safe.",
    published: "2026-02-01",
    minutes: 6,
    tags: ["php", "tooling"] satisfies readonly Tag[],
    href: "https://getrector.com/blog/introducing-safe-and-progressive-strict-type-adoption-rule",
    venue: "Rector",
  },
] as const;

export const commands = [
  { id: "h", label: ":h", hint: "help", href: "#help" },
  { id: "e", label: ":e", hint: "edit", href: "#edit" },
  { id: "grep", label: ":grep", hint: "search this site", href: "#grep" },
  { id: "gx", label: ":gx", hint: "open links", href: "#gx" },
  { id: "q", label: ":q", hint: "quit", href: "#quit" },
  { id: "w", label: ":w", hint: "write", href: "#write" },
  { id: "wq", label: ":wq", hint: "write and quit", href: "/" },
  { id: "y", label: ":y", hint: "yank url", href: "#yank" },
  { id: "checkhealth", label: ":checkhealth", hint: "health", href: "#health" },
  { id: "rot13", label: ":g?", hint: "rot13", href: "#rot13" },
] as const;

export function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export type SearchHit = {
  id: string;
  label: string;
  hint: string;
  href: string;
  hay: string;
};

export function searchIndex(): SearchHit[] {
  const hits: SearchHit[] = [];

  for (const item of nav) {
    hits.push({
      id: `page-${item.id}`,
      label: item.label,
      hint: item.file,
      href: item.href,
      hay: `${item.label} ${item.file} page`,
    });
  }

  for (const pkg of packages) {
    hits.push({
      id: `pkg-${pkg.name}`,
      label: pkg.name,
      hint: "package",
      href: `/projects#pkg-${slug(pkg.name)}`,
      hay: `${pkg.name} ${pkg.blurb} ${pkg.tags.join(" ")} package`,
    });
  }

  for (const item of contributions) {
    hits.push({
      id: `oss-${item.name}`,
      label: item.name,
      hint: "contributions",
      href: `/projects#oss-${slug(item.name)}`,
      hay: `${item.name} ${item.blurb} ${item.tags.join(" ")}`,
    });
  }

  for (const item of rfcs) {
    hits.push({
      id: `rfc-${item.name}`,
      label: item.name,
      hint: "rfc",
      href: `/projects#rfc-${slug(item.name)}`,
      hay: `${item.name} ${item.venue} ${item.status} rfc`,
    });
  }

  for (const group of kit) {
    for (const item of group.items) {
      if ("parts" in item) {
        for (const part of item.parts) {
          hits.push({
            id: `kit-${group.section}-${item.key}-${part.label}`,
            label: part.label,
            hint: group.section,
            href: `/uses#use-${group.section}-${item.key}`,
            hay: `${group.section} ${item.key} ${part.label} uses`,
          });
        }
      } else {
        hits.push({
          id: `kit-${group.section}-${item.key}`,
          label: item.value,
          hint: group.section,
          href: `/uses#use-${group.section}-${item.key}`,
          hay: `${group.section} ${item.key} ${item.value} uses`,
        });
      }
    }
  }

  for (const job of jobs) {
    hits.push({
      id: `job-${job.org}`,
      label: job.org,
      hint: "cv",
      href: `/cv#job-${slug(job.org)}`,
      hay: `${job.org} ${job.loc} ${job.roles.map((role) => `${role.title} ${role.points.join(" ")}`).join(" ")}`,
    });
  }

  for (const item of education) {
    hits.push({
      id: `edu-${item.cred}`,
      label: item.cred,
      hint: "cv",
      href: `/cv#edu-${slug(item.cred)}`,
      hay: `${item.org} ${item.cred} ${item.note} education`,
    });
  }

  for (const item of awards) {
    hits.push({
      id: `award-${item.name}`,
      label: item.name,
      hint: "cv",
      href: `/cv#award-${slug(item.name)}`,
      hay: `${item.name} ${"note" in item ? item.note : ""} award`,
    });
  }

  for (const item of licenses) {
    hits.push({
      id: `license-${item.name}`,
      label: item.name,
      hint: "cv",
      href: `/cv#license-${slug(item.name)}`,
      hay: `${item.name} license certification`,
    });
  }

  for (const item of articles) {
    hits.push({
      id: `article-${item.title}`,
      label: item.title,
      hint: item.venue,
      href: `/writing#article-${slug(item.title)}`,
      hay: plainText(`${item.title} ${item.description} ${item.venue} ${tagText(item.tags)} writing`),
    });
  }

  for (const item of papers) {
    hits.push({
      id: `paper-${item.title}`,
      label: item.title,
      hint: item.venue,
      href: `/cv#paper-${slug(item.title)}`,
      hay: `${item.title} ${item.venue} paper`,
    });
  }

  return hits;
}
