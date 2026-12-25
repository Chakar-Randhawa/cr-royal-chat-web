// Generates the built-in sticker pack: public/stickers/<id>.svg
//
// All artwork is original and drawn from simple geometric shapes, so the pack
// carries no third-party licence. Run `node scripts/generate-stickers.mjs`
// after editing; the generated files are committed. The id list here must match
// lib/stickers.ts (a unit test enforces it).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = process.env.STICKER_OUT_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "public", "stickers");
mkdirSync(OUT, { recursive: true });

const INK = "#3D2B12";
const FONT = `font-family="Arial Black, Impact, Arial, Helvetica, sans-serif" font-weight="900"`;

const svg = (defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">` +
  (defs ? `<defs>${defs}</defs>` : "") +
  body +
  `</svg>\n`;

// ---- faces ------------------------------------------------------------
function faceBase({ light = "#FFE066", dark = "#FFB300", edge = "#D98A00" } = {}) {
  return {
    defs: `<radialGradient id="f" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`,
    body:
      `<circle cx="256" cy="256" r="210" fill="#fff"/>` +
      `<circle cx="256" cy="256" r="194" fill="url(#f)" stroke="${edge}" stroke-width="6"/>`,
  };
}
const dotEyes = (r = 24, y = 228) =>
  `<ellipse cx="184" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="${INK}"/><ellipse cx="328" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="${INK}"/>` +
  `<circle cx="${184 + r * 0.35}" cy="${y - r * 0.5}" r="${r * 0.32}" fill="#fff"/><circle cx="${328 + r * 0.35}" cy="${y - r * 0.5}" r="${r * 0.32}" fill="#fff"/>`;
const blush = (o = 0.55) =>
  `<ellipse cx="132" cy="296" rx="34" ry="22" fill="#FF7A8A" opacity="${o}"/><ellipse cx="380" cy="296" rx="34" ry="22" fill="#FF7A8A" opacity="${o}"/>`;
const stroke = (d, w = 12, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const heartPath = (cx, cy, s) =>
  `M${cx} ${cy + 38 * s} C${cx - 70 * s} ${cy - 5 * s} ${cx - 44 * s} ${cy - 55 * s} ${cx} ${cy - 22 * s} C${cx + 44 * s} ${cy - 55 * s} ${cx + 70 * s} ${cy - 5 * s} ${cx} ${cy + 38 * s}Z`;
const tear = (x, y, s = 1) =>
  `<path d="M${x} ${y} C${x - 22 * s} ${y + 34 * s} ${x - 18 * s} ${y + 58 * s} ${x} ${y + 58 * s} C${x + 18 * s} ${y + 58 * s} ${x + 22 * s} ${y + 34 * s} ${x} ${y}Z" fill="#4FC3F7" stroke="#0288D1" stroke-width="4"/>`;

const stickers = {};

stickers.smile = () => {
  const f = faceBase();
  return svg(f.defs, f.body + dotEyes() + blush() + stroke("M170 318 Q256 392 342 318", 14));
};
stickers.grin = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      stroke("M150 232 Q184 192 218 232", 14) + stroke("M294 232 Q328 192 362 232", 14) +
      `<path d="M138 290 Q256 440 374 290 Z" fill="${INK}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M152 296 Q256 330 360 296 L356 318 Q256 352 156 318Z" fill="#fff"/>` +
      `<path d="M200 376 Q256 350 312 376 Q256 420 200 376Z" fill="#FF6B81"/>` + blush(0.45)
  );
};
stickers.laugh = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      stroke("M150 206 L214 232 L150 258", 16) + stroke("M362 206 L298 232 L362 258", 16) +
      `<path d="M148 288 Q256 450 364 288 Z" fill="${INK}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M196 372 Q256 344 316 372 Q256 424 196 372Z" fill="#FF6B81"/>` +
      tear(108, 262) + tear(404, 262)
  );
};
stickers.love = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      `<path d="${heartPath(184, 232, 0.95)}" fill="#E53935" stroke="#B71C1C" stroke-width="5"/>` +
      `<path d="${heartPath(328, 232, 0.95)}" fill="#E53935" stroke="#B71C1C" stroke-width="5"/>` +
      `<circle cx="166" cy="214" r="9" fill="#fff" opacity=".8"/><circle cx="310" cy="214" r="9" fill="#fff" opacity=".8"/>` +
      stroke("M170 316 Q256 398 342 316", 14) + blush(0.5)
  );
};
stickers.wow = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      stroke("M140 168 Q184 140 228 168", 12) + stroke("M284 168 Q328 140 372 168", 12) +
      `<circle cx="184" cy="226" r="34" fill="#fff" stroke="${INK}" stroke-width="8"/><circle cx="328" cy="226" r="34" fill="#fff" stroke="${INK}" stroke-width="8"/>` +
      `<circle cx="184" cy="230" r="15" fill="${INK}"/><circle cx="328" cy="230" r="15" fill="${INK}"/>` +
      `<ellipse cx="256" cy="344" rx="40" ry="52" fill="${INK}"/><ellipse cx="256" cy="362" rx="22" ry="26" fill="#FF6B81"/>`
  );
};
stickers.sad = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body + dotEyes(22, 236) +
      stroke("M138 196 L212 174", 12) + stroke("M374 196 L300 174", 12) +
      stroke("M178 360 Q256 308 334 360", 14) + tear(340, 266)
  );
};
stickers.cry = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      stroke("M150 238 Q184 204 218 238", 14) + stroke("M294 238 Q328 204 362 238", 14) +
      `<path d="M176 244 Q150 330 160 400 L196 400 Q196 330 206 252Z" fill="#4FC3F7" opacity=".85"/>` +
      `<path d="M336 244 Q362 330 352 400 L316 400 Q316 330 306 252Z" fill="#4FC3F7" opacity=".85"/>` +
      `<path d="M170 372 Q256 308 342 372 Q256 350 170 372Z" fill="${INK}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>`
  );
};
stickers.angry = () => {
  const f = faceBase({ light: "#FF9A76", dark: "#FF5A36", edge: "#C23B1C" });
  return svg(
    f.defs,
    f.body +
      `<ellipse cx="184" cy="244" rx="22" ry="26" fill="${INK}"/><ellipse cx="328" cy="244" rx="22" ry="26" fill="${INK}"/>` +
      `<path d="M128 190 L224 226" stroke="${INK}" stroke-width="20" stroke-linecap="round"/><path d="M384 190 L288 226" stroke="${INK}" stroke-width="20" stroke-linecap="round"/>` +
      `<path d="M176 362 Q256 306 336 362 L322 378 Q256 336 190 378Z" fill="${INK}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`
  );
};
stickers.cool = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      `<rect x="114" y="196" width="130" height="86" rx="30" fill="#111"/><rect x="268" y="196" width="130" height="86" rx="30" fill="#111"/>` +
      `<rect x="236" y="214" width="40" height="16" rx="8" fill="#111"/>` +
      `<path d="M134 212 L170 212" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".5"/><path d="M288 212 L324 212" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".5"/>` +
      stroke("M178 336 Q272 384 346 314", 14)
  );
};
stickers.wink = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body + stroke("M146 232 Q184 198 222 232", 14) +
      `<ellipse cx="328" cy="228" rx="24" ry="30" fill="${INK}"/><circle cx="337" cy="214" r="8" fill="#fff"/>` +
      stroke("M160 316 Q256 396 352 316", 14) +
      `<path d="M262 354 Q262 408 300 408 Q338 408 338 354Z" fill="#FF6B81" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` + blush(0.45)
  );
};
stickers.sleepy = () => {
  const f = faceBase({ light: "#FFE9A0", dark: "#FFCB5C" });
  return svg(
    f.defs,
    f.body + stroke("M144 240 Q184 268 224 240", 14) + stroke("M288 240 Q328 268 368 240", 14) +
      `<ellipse cx="256" cy="346" rx="22" ry="16" fill="${INK}"/>` +
      `<text x="352" y="150" ${FONT} font-size="64" fill="#5C6BC0" stroke="#fff" stroke-width="6" paint-order="stroke">Z</text>` +
      `<text x="398" y="104" ${FONT} font-size="44" fill="#5C6BC0" stroke="#fff" stroke-width="5" paint-order="stroke">z</text>`
  );
};
stickers.think = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body + dotEyes(20, 240) +
      stroke("M136 190 Q176 166 220 186", 12) + stroke("M290 168 L376 154", 12) +
      stroke("M196 348 L316 336", 14) +
      `<circle cx="402" cy="96" r="52" fill="#fff" stroke="#9E9E9E" stroke-width="6"/><text x="402" y="120" text-anchor="middle" ${FONT} font-size="70" fill="#5C6BC0">?</text>`
  );
};
stickers.party = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body +
      `<path d="M256 22 L176 150 L336 150Z" fill="#7E57C2" stroke="#4527A0" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M216 90 L296 110 M196 122 L316 134" stroke="#FFD54F" stroke-width="10" stroke-linecap="round"/><circle cx="256" cy="24" r="14" fill="#FF6B81"/>` +
      dotEyes(22, 252) + stroke("M170 330 Q256 404 342 330", 14) + blush() +
      `<circle cx="80" cy="120" r="12" fill="#FF6B81"/><circle cx="440" cy="150" r="12" fill="#4FC3F7"/><rect x="70" y="300" width="22" height="10" rx="4" fill="#66BB6A" transform="rotate(30 81 305)"/><rect x="420" y="330" width="22" height="10" rx="4" fill="#FFB300" transform="rotate(-25 431 335)"/><circle cx="452" cy="250" r="9" fill="#AB47BC"/>`
  );
};
stickers.blush = () => {
  const f = faceBase();
  return svg(
    f.defs,
    f.body + `<ellipse cx="190" cy="240" rx="14" ry="18" fill="${INK}"/><ellipse cx="322" cy="240" rx="14" ry="18" fill="${INK}"/>` +
      `<ellipse cx="130" cy="294" rx="42" ry="28" fill="#FF6B81" opacity=".7"/><ellipse cx="382" cy="294" rx="42" ry="28" fill="#FF6B81" opacity=".7"/>` +
      stroke("M222 340 Q256 362 290 340", 12)
  );
};

// ---- objects ----------------------------------------------------------
stickers.heart = () =>
  svg(
    `<linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF6B81"/><stop offset="1" stop-color="#D81B3F"/></linearGradient>`,
    `<path d="${heartPath(256, 262, 3.6)}" fill="#fff" stroke="#fff" stroke-width="40" stroke-linejoin="round"/>` +
      `<path d="${heartPath(256, 262, 3.6)}" fill="url(#h)" stroke="#B0102F" stroke-width="7" stroke-linejoin="round"/>` +
      `<path d="M150 190 Q170 150 214 158" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" opacity=".6"/>`
  );
stickers.fire = () =>
  svg(
    `<linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD54F"/><stop offset="1" stop-color="#F4511E"/></linearGradient>`,
    `<path d="M262 40 C290 120 392 160 392 292 C392 392 326 456 256 456 C186 456 120 396 120 312 C120 262 148 224 176 200 C178 236 198 252 214 252 C200 170 226 92 262 40Z" fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"/>` +
      `<path d="M262 40 C290 120 392 160 392 292 C392 392 326 456 256 456 C186 456 120 396 120 312 C120 262 148 224 176 200 C178 236 198 252 214 252 C200 170 226 92 262 40Z" fill="url(#a)" stroke="#C62800" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M256 456 C214 456 186 420 186 376 C186 330 224 300 244 262 C262 300 326 328 326 380 C326 424 298 456 256 456Z" fill="#FFE082"/>`
  );
const starPath = "M256 40 L316 184 L472 196 L354 298 L390 450 L256 370 L122 450 L158 298 L40 196 L196 184Z";
stickers.star = () =>
  svg(
    `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFEE58"/><stop offset="1" stop-color="#FFB300"/></linearGradient>`,
    `<path d="${starPath}" fill="#fff" stroke="#fff" stroke-width="40" stroke-linejoin="round"/>` +
      `<path d="${starPath}" fill="url(#s)" stroke="#E69100" stroke-width="7" stroke-linejoin="round"/>` +
      `<circle cx="218" cy="264" r="12" fill="${INK}"/><circle cx="294" cy="264" r="12" fill="${INK}"/><path d="M226 300 Q256 328 286 300" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>`
  );
stickers["thumbs-up"] = () =>
  svg(
    `<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD7A8"/><stop offset="1" stop-color="#F2A65A"/></linearGradient>`,
    `<g fill="#fff" stroke="#fff" stroke-width="36" stroke-linejoin="round"><rect x="56" y="222" width="92" height="214" rx="18"/><path d="M168 236 C214 206 226 150 232 94 C234 66 276 62 286 94 C296 128 280 172 270 198 L420 198 C452 198 460 244 436 262 C458 284 452 318 428 330 C446 352 438 384 410 394 C422 418 404 446 376 446 L190 446 C176 446 168 436 168 422Z"/></g>` +
      `<rect x="56" y="222" width="92" height="214" rx="18" fill="#42A5F5" stroke="#1565C0" stroke-width="6"/>` +
      `<path d="M168 236 C214 206 226 150 232 94 C234 66 276 62 286 94 C296 128 280 172 270 198 L420 198 C452 198 460 244 436 262 C458 284 452 318 428 330 C446 352 438 384 410 394 C422 418 404 446 376 446 L190 446 C176 446 168 436 168 422Z" fill="url(#k)" stroke="#C47A2C" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M300 262 L418 262 M300 330 L412 330 M300 394 L400 394" stroke="#C47A2C" stroke-width="6" stroke-linecap="round" opacity=".6"/>`
  );
stickers.coffee = () =>
  svg(
    "",
    `<g fill="#fff" stroke="#fff" stroke-width="38" stroke-linejoin="round"><path d="M110 210 H350 V330 Q350 430 230 430 Q110 430 110 330Z"/><path d="M350 240 H392 Q432 240 432 288 Q432 336 392 336 H346"/></g>` +
      `<path d="M110 210 H350 V330 Q350 430 230 430 Q110 430 110 330Z" fill="#8D6E63" stroke="#4E342E" stroke-width="7" stroke-linejoin="round"/>` +
      `<path d="M350 244 H390 Q420 244 420 288 Q420 332 390 332 H346" fill="none" stroke="#4E342E" stroke-width="22" stroke-linecap="round"/>` +
      `<ellipse cx="230" cy="210" rx="120" ry="26" fill="#5D4037" stroke="#4E342E" stroke-width="6"/>` +
      `<path d="M178 150 Q150 120 182 90 Q210 62 182 34 M262 150 Q234 120 266 90 Q294 62 266 34" fill="none" stroke="#B0BEC5" stroke-width="14" stroke-linecap="round"/>` +
      `<path d="M158 270 Q158 350 186 392" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".35"/>`
  );
stickers.done = () =>
  svg(
    `<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#81C784"/><stop offset="1" stop-color="#2E9D4F"/></linearGradient>`,
    `<circle cx="256" cy="256" r="214" fill="#fff"/><circle cx="256" cy="256" r="196" fill="url(#d)" stroke="#1B7A38" stroke-width="7"/>` +
      `<path d="M148 262 L226 340 L370 180" fill="none" stroke="#fff" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>`
  );
stickers.nope = () =>
  svg(
    `<linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A80"/><stop offset="1" stop-color="#E53935"/></linearGradient>`,
    `<circle cx="256" cy="256" r="214" fill="#fff"/><circle cx="256" cy="256" r="196" fill="url(#n)" stroke="#A81E1B" stroke-width="7"/>` +
      `<path d="M168 168 L344 344 M344 168 L168 344" fill="none" stroke="#fff" stroke-width="46" stroke-linecap="round"/>`
  );

// ---- word badges ------------------------------------------------------
function badge(text, c1, c2, edge, { size = 150, tilt = -6, y = 288 } = {}) {
  const len = Math.min(380, Math.round(text.length * size * 0.62));
  return svg(
    `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`,
    `<g transform="rotate(${tilt} 256 256)">` +
      `<rect x="30" y="140" width="452" height="232" rx="64" fill="#fff"/>` +
      `<rect x="48" y="158" width="416" height="196" rx="48" fill="url(#b)" stroke="${edge}" stroke-width="7"/>` +
      `<text x="256" y="${y}" text-anchor="middle" ${FONT} font-size="${size}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#fff" stroke="${edge}" stroke-width="10" paint-order="stroke" stroke-linejoin="round">${text}</text>` +
      `</g>`
  );
}
stickers.ok = () => badge("OK", "#66BB6A", "#2E9D4F", "#1B6B31", { size: 170, y: 300 });
stickers.lol = () => badge("LOL", "#FFCA28", "#FB8C00", "#B25C00", { size: 160, y: 296, tilt: 5 });
stickers.yes = () => badge("YES", "#4DD0E1", "#0097A7", "#00606B", { size: 150, y: 292 });
stickers.no = () => badge("NO", "#FF8A80", "#E53935", "#A81E1B", { size: 170, y: 300, tilt: 5 });
stickers.gg = () => badge("GG", "#BA68C8", "#7B1FA2", "#4A0072", { size: 170, y: 300 });
stickers.hello = () => badge("HELLO", "#64B5F6", "#1E88E5", "#0D47A1", { size: 120, y: 280, tilt: 4 });
stickers.bye = () => badge("BYE", "#F48FB1", "#D81B60", "#880E4F", { size: 150, y: 292, tilt: -4 });
stickers.thanks = () => badge("THANKS", "#FFB74D", "#F57C00", "#A04A00", { size: 104, y: 274 });
stickers.sorry = () => badge("SORRY", "#90A4AE", "#546E7A", "#2F3F47", { size: 118, y: 278, tilt: 4 });

for (const [id, make] of Object.entries(stickers)) {
  writeFileSync(join(OUT, `${id}.svg`), make());
}
console.log(`wrote ${Object.keys(stickers).length} stickers to ${OUT}`);
console.log(Object.keys(stickers).join(" "));
