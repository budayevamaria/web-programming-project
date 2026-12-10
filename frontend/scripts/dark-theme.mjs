/**
 * Builds src/styles/dark.generated.css: the dark theme.
 *
 * HomeSync's stylesheets write colours directly (#262626, #f5f5f5 …) instead of using
 * variables, so this script reads every stylesheet and, for each rule that sets a colour,
 * writes a twin rule under html[data-theme='dark'] with a dark-theme colour:
 *   - backgrounds: light → dark (white cards become dark surfaces, pastels become deep tints)
 *   - text: dark → light (and white text on dark buttons becomes dark)
 *   - borders, outlines, rings: light → a visible mid-dark tone
 * The twin's selector is one step more specific, so it wins exactly where the original did.
 * Hand-made adjustments live in src/styles/dark.css (loaded after this file).
 *
 * Run after changing any stylesheet:  npm run theme:dark
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../src');
const OUT = path.join(src, 'styles/dark.generated.css');
const DARK = "html[data-theme='dark']";

// Stylesheets in the order main.jsx loads them, then any loaded only by pages
const mainJsx = fs.readFileSync(path.join(src, 'main.jsx'), 'utf8');
const ordered = [...mainJsx.matchAll(/import '\.\/(styles[^']*\.css)'/g)].map((m) => m[1]);
const all = ['styles.css', ...fs.readdirSync(path.join(src, 'styles')).map((f) => `styles/${f}`)];
const skip = new Set(['styles/dark.generated.css', 'styles/dark.css']);
const files = [...new Set([...ordered, ...all])].filter((f) => f.endsWith('.css') && !skip.has(f));

// ---- colour maths -------------------------------------------------------------------------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l, l, l].map((v) => Math.round(v * 255));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255));
}

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;

function parse(c) {
  if (c === 'white') return [255, 255, 255, 1];
  if (c === 'black') return [0, 0, 0, 1];
  if (c.startsWith('#')) {
    let h = c.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const parts = c.replace(/rgba?\(|\)/g, '').split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.some(Number.isNaN)) return null;
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

function format([r, g, b, a]) {
  if (a >= 1) return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})`;
}

/** The dark-theme version of one colour, for a role: 'bg' | 'border' | 'text'. */
function darken(color, role) {
  const p = parse(color);
  if (!p) return color;
  const [r, g, b, a] = p;
  // Soft shadows (black/near-black with transparency) work on dark too: keep them
  if (a < 1 && r < 70 && g < 70 && b < 70 && role !== 'text') return format([0, 0, 0, Math.min(0.5, a * 3)]);
  const [h, s, l] = rgbToHsl(r, g, b);
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  const neutral = chroma < 0.08;
  let S = s;
  let L = l;
  if (role === 'text') {
    if (neutral) {
      L = l < 0.6 ? 0.98 - l * 0.75 : 0.12 + (1 - l) * 0.5;
    } else if (l < 0.55) {
      L = 0.7 + (0.55 - l) * 0.25;
      S = Math.min(s, 0.55);
    }
  } else if (role === 'border') {
    if (neutral) {
      L = l >= 0.5 ? 0.17 + (1 - l) * 0.8 : 0.95 - l * 0.6;
    } else if (l >= 0.6) {
      L = 0.42;
      S = Math.min(s, 0.45);
    }
  } else if (neutral) {
    L = l >= 0.5 ? 0.115 + (1 - l) * 0.95 : 0.95 - l * 0.6;
    S = s * 0.5;
  } else if (l >= 0.6) {
    // pastel fills become deep tints of the same hue
    L = 0.17 + (1 - l) * 0.35;
    S = Math.min(s, 0.45) * 0.75;
  }
  const [R, G, B] = hslToRgb(h, clamp(S), clamp(L));
  return format([R, G, B, a]);
}

// ---- which colours does a declaration hold? ------------------------------------------------
const TEXT = /^(color|-webkit-text-fill-color|caret-color|fill|stroke|text-decoration-color|text-emphasis-color)$/;
const BG = /^(background|background-color|background-image|background-repeat|background-position|background-size)$/;
const BORDER = /^(border|border-(top|right|bottom|left|block|inline)(-color)?|border-color|outline|outline-color|box-shadow|accent-color|column-rule|column-rule-color)$/;

function roleOf(prop, varRoles) {
  if (prop.startsWith('--')) return varRoles.get(prop) || null;
  if (TEXT.test(prop)) return 'text';
  if (BG.test(prop)) return 'bg';
  if (BORDER.test(prop)) return 'border';
  return null;
}

/** Swap every colour in a value; icons drawn in data: URLs get text colours. */
function mapValue(value, role) {
  let out = value.replace(/url\((["']?)data:image\/svg\+xml[^)]*\)/g, (url) =>
    url.replace(/%23([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (m, hex) => `%23${darken(`#${hex}`, 'text').slice(1)}`)
  );
  out = out.replace(/(url\([^)]*\))|(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b)/g, (m, url, color) =>
    url ? url : darken(color, role)
  );
  return out;
}

function darkSelector(sel) {
  const s = sel.trim();
  if (s === ':root' || s === 'html') return DARK;
  if (/^html(?=[\s:.[>~+]|$)/.test(s)) return s.replace(/^html/, DARK);
  if (/^:root(?=[\s:.[>~+])/.test(s)) return s.replace(/^:root/, DARK);
  return `${DARK} ${s}`;
}

// ---- read all stylesheets -----------------------------------------------------------------
const roots = files.map((f) => ({ file: f, root: postcss.parse(fs.readFileSync(path.join(src, f), 'utf8'), { from: f }) }));

// Pass 1: how each custom property is used decides its role (--bg used as background → 'bg')
const votes = new Map();
for (const { root } of roots) {
  root.walkDecls((d) => {
    const role = TEXT.test(d.prop) ? 'text' : BG.test(d.prop) ? 'bg' : BORDER.test(d.prop) ? 'border' : null;
    if (!role) return;
    for (const m of d.value.matchAll(/var\((--[\w-]+)/g)) {
      const v = votes.get(m[1]) || { text: 0, bg: 0, border: 0 };
      v[role] += 1;
      votes.set(m[1], v);
    }
  });
}
const varRoles = new Map(
  [...votes].map(([name, v]) => [name, Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]])
);

// Pass 2: write the twins
const out = postcss.root();
let rules = 0;
for (const { file, root } of roots) {
  out.append(postcss.comment({ text: ` ${file} ` }));
  root.walkRules((rule) => {
    // nothing to do inside @keyframes
    for (let p = rule.parent; p; p = p.parent) if (p.type === 'atrule' && /keyframes$/.test(p.name)) return;
    const decls = [];
    let changed = false;
    rule.each((d) => {
      if (d.type !== 'decl') return;
      const role = roleOf(d.prop, varRoles);
      if (!role) return;
      const hasColor = COLOR_RE.test(d.value);
      COLOR_RE.lastIndex = 0;
      const value = hasColor ? mapValue(d.value, role) : d.value;
      if (value !== d.value) changed = true;
      // Copied even when nothing changes ("transparent", "none", "inherit", var(…), a colour that is
      // already right): every twin is one step more specific than its original, so a rule that
      // only says "background: transparent" must get a twin too, or the twin of some broader rule
      // (say, "button { background: … }") would beat it in the dark theme but not in the light one.
      decls.push(postcss.decl({ prop: d.prop, value, important: d.important }));
    });
    COLOR_RE.lastIndex = 0;
    if (!decls.length) return;
    // custom properties only matter when their value changes
    if (!changed && decls.every((d) => d.prop.startsWith('--'))) return;
    const twin = postcss.rule({ selectors: rule.selectors.map(darkSelector) });
    decls.forEach((d) => twin.append(d));
    // keep the same @media / @supports around it
    let node = twin;
    for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent) {
      const at = postcss.atRule({ name: p.name, params: p.params });
      at.append(node);
      node = at;
    }
    out.append(node);
    rules += 1;
  });
}

const header = `/* GENERATED by scripts/dark-theme.mjs: do not edit by hand (run \`npm run theme:dark\`).\n   Hand-made dark-theme rules go in dark.css. */\n`;
fs.writeFileSync(OUT, header + out.toString().replace(/\n{3,}/g, '\n\n') + '\n');
console.log(`dark theme: ${rules} rules from ${files.length} stylesheets → ${path.relative(process.cwd(), OUT)}`);
