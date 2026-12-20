export const tags = ["laravel", "neovim", "performance", "pest", "php", "testing", "tooling"] as const;

export type Tag = (typeof tags)[number];

export const tagText = (values: readonly Tag[]) => values.map((tag) => `#${tag}`).join(" ");
