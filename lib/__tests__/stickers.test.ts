import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_STICKERS, STICKER_SECTIONS, STICKER_URL_PATTERN, stickerToMedia, stickerUrl } from "@/lib/stickers";
import { GIF_URL_PATTERN } from "@/lib/gif/giphy";

const ROOT = join(__dirname, "..", "..");
const STICKER_DIR = join(ROOT, "public", "stickers");

describe("sticker catalog", () => {
  it("has unique, url-safe ids and non-empty labels", () => {
    const ids = ALL_STICKERS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const sticker of ALL_STICKERS) {
      expect(stickerUrl(sticker.id)).toMatch(STICKER_URL_PATTERN);
      expect(sticker.label.trim().length).toBeGreaterThan(0);
    }
  });

  it("every section has stickers", () => {
    for (const section of STICKER_SECTIONS) expect(section.stickers.length).toBeGreaterThan(0);
  });

  it("builds sticker media the database will accept", () => {
    const media = stickerToMedia({ id: "thumbs-up", label: "Thumbs up" });
    expect(media).toMatchObject({ url: "/stickers/thumbs-up.svg", type: "image/svg+xml", kind: "sticker", alt: "Thumbs up" });
    expect(media.url).toMatch(STICKER_URL_PATTERN);
  });
});

describe("sticker files", () => {
  const files = readdirSync(STICKER_DIR).filter((f) => f.endsWith(".svg"));

  it("match the catalog exactly (no missing file, no orphan file)", () => {
    expect(files.map((f) => f.replace(/\.svg$/, "")).sort()).toEqual(ALL_STICKERS.map((s) => s.id).sort());
  });

  it.each(files)("%s is a small, self-contained, script-free SVG", (file) => {
    const svg = readFileSync(join(STICKER_DIR, file), "utf8");
    expect(statSync(join(STICKER_DIR, file)).size).toBeLessThan(8 * 1024);
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
    expect(svg).toMatch(/viewBox="0 0 512 512"/);
    // Nothing that can run code or reach the network, even though an <img> would not execute it.
    expect(svg).not.toMatch(/<script|<foreignObject|<image|<use\b|<style|<!DOCTYPE|<!ENTITY|javascript:/i);
    expect(svg).not.toMatch(/\son[a-z]+\s*=/i);
    expect(svg).not.toMatch(/(?:href|src)\s*=|url\(\s*["']?(?:https?:|\/\/|data:)/i);
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  });

  it("are exactly what the generator produces (no hand-edited drift)", () => {
    const out = mkdtempSync(join(tmpdir(), "stickers-"));
    try {
      execFileSync(process.execPath, [join(ROOT, "scripts", "generate-stickers.mjs")], {
        env: { ...process.env, STICKER_OUT_DIR: out },
        stdio: "pipe",
      });
      const generated = readdirSync(out).sort();
      expect(generated).toEqual(files.slice().sort());
      for (const file of generated) {
        expect(readFileSync(join(out, file), "utf8")).toBe(readFileSync(join(STICKER_DIR, file), "utf8"));
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

describe("TypeScript patterns match the database rules", () => {
  const migration = readFileSync(join(ROOT, "supabase", "migrations", "0015_stickers_and_gifs.sql"), "utf8");
  /** A JS regex source written for a JS literal, as the same pattern in a SQL string. */
  const asSql = (re: RegExp) => re.source.replace(/\\\//g, "/");

  it("sticker url rule", () => {
    expect(migration).toContain(`'${asSql(STICKER_URL_PATTERN)}'`);
  });

  it("gif url rule", () => {
    expect(migration).toContain(`'${asSql(GIF_URL_PATTERN)}'`);
  });
});
