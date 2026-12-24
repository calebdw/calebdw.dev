const codeSpan = /`([^`]+)`/g;

export const plainText = (value: string) => value.replace(codeSpan, "$1");

export const splitCode = (value: string) =>
  value.split(codeSpan).map((text, index) => ({ text, code: index % 2 === 1 }));

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export const straightQuotes = (value: string) => value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

export const htmlText = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, "")
    .replace(/<\/?(?:a|abbr|b|code|del|em|i|kbd|mark|s|small|span|strong|sub|sup|time)\b[^>]*>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      if (dec) return String.fromCodePoint(Number(dec));
      return entities[name] ?? all;
    })
    .replace(/\s+/g, " ")
    .trim();
