import { readFile } from "node:fs/promises";
import { join } from "node:path";
import satori, { type Font } from "satori";
import sharp from "sharp";
import { site } from "@/data/site";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

type Child = Node | string;
type Node = { type: string; props: Record<string, unknown> };

const el = (
  type: string,
  style: Record<string, unknown>,
  children?: Child | Child[],
  props: Record<string, unknown> = {},
): Node => ({ type, props: { ...props, style: { display: "flex", ...style }, children } });

const fontFile = (path: string) =>
  readFile(join(process.cwd(), "node_modules/@fontsource", `${path}.woff`));

let assets: Promise<{ fonts: Font[]; portrait: string }> | undefined;

async function loadAssets() {
  const [title, mono, portrait] = await Promise.all([
    fontFile("outfit/files/outfit-latin-600-normal"),
    fontFile("ibm-plex-mono/files/ibm-plex-mono-latin-600-normal"),
    sharp(join(process.cwd(), "src/assets/headshot.webp")).resize(640, 640).png().toBuffer(),
  ]);
  return {
    fonts: [
      { name: "Outfit", data: title, weight: 600 as const, style: "normal" as const },
      { name: "Plex", data: mono, weight: 600 as const, style: "normal" as const },
    ],
    portrait: `data:image/png;base64,${portrait.toString("base64")}`,
  };
}

const titleSize = (title: string) => {
  if (title.length <= 32) return 92;
  if (title.length <= 60) return 78;
  if (title.length <= 90) return 64;
  return 52;
};

export async function renderCard(title: string, ...details: string[]) {
  assets ??= loadAssets();
  const { fonts, portrait } = await assets;

  const card = el(
    "div",
    {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      backgroundColor: "#1a1b26",
      backgroundImage: "radial-gradient(circle at 85% 45%, #283052 0%, #1a1b26 55%)",
      color: "#c0caf5",
    },
    [
      el(
        "div",
        {
          height: 84,
          padding: "0 64px",
          alignItems: "center",
          backgroundColor: "#16161e",
          borderBottom: "2px solid #3b4261",
          fontFamily: "Plex",
          fontSize: 36,
        },
        [el("span", { color: "#7aa2f7" }, "~"), el("span", {}, site.handle)],
      ),
      el(
        "div",
        {
          flex: 1,
          padding: "0 64px",
          alignItems: "center",
          justifyContent: "space-between",
        },
        [
          el("div", { width: 720, flexDirection: "column" }, [
            el(
              "div",
              {
                fontFamily: "Outfit",
                fontSize: titleSize(title),
                lineHeight: 1.08,
                letterSpacing: "-0.03em",
                textWrap: "balance",
              },
              title,
            ),
            ...details.map((detail, i) =>
              el(
                "div",
                {
                  marginTop: i === 0 ? 32 : 12,
                  fontFamily: "Plex",
                  fontSize: details.length === 1 ? 48 : 32,
                  color: i === 0 ? "#7dcfff" : "#a9b1d6",
                },
                detail,
              ),
            ),
          ]),
          el(
            "img",
            { width: 320, height: 320, borderRadius: 165, border: "5px solid #7aa2f7" },
            undefined,
            { src: portrait, width: 320, height: 320 },
          ),
        ],
      ),
    ],
  );

  const svg = await satori(card as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts,
  });
  return sharp(Buffer.from(svg)).png().toBuffer();
}
