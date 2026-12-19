import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';
import { DOMParser } from '@xmldom/xmldom';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CARDS_DIR = path.join(HERE, 'cards');
const DATA_FILE = path.join(HERE, 'data', 'github.json');
const CONFIG = JSON.parse(readFileSync(path.join(HERE, 'config.json'), 'utf8'));
const require = createRequire(import.meta.url);
const FONT_FILE = path.join(path.dirname(require.resolve('jetbrains-mono/package.json')), 'fonts', 'webfonts', 'JetBrainsMono-Regular.woff2');

export const THEMES = {
  light: {
    name: 'light',
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    sub: '#7A5E5A',
    levels: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    face: ['#9A0B10', '#B60E14', '#E1141A', '#F08A80', '#F3A79F', '#F7C6BF', '#FBE3DE']
  },
  dark: {
    name: 'dark',
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    sub: '#A98F8B',
    levels: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    face: ['#FF5A5E', '#E1141A', '#9A1218', '#7A1016', '#5A0D12', '#4A0D11', '#3D0C10']
  }
};

const LANG_COLORS = {
  Python: '#3572A5',
  Java: '#B07219',
  'C++': '#F34B7D',
  JavaScript: '#F1E05A',
  TypeScript: '#3178C6',
  Shell: '#89E051',
  HTML: '#E34C26',
  CSS: '#563D7C',
  C: '#555555',
  PowerShell: '#012456'
};
const OTHER_COLOR = '#9A8A86';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NAME_GLYPHS = {
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  e: ['.....', '.###.', '#...#', '#####', '#....', '#...#', '.###.'],
  a: ['.....', '.###.', '....#', '.####', '#...#', '#...#', '.####']
};
const NAME_AT = [['C', 0], ['S', 8], ['h', 14], ['e', 20], ['a', 26]];
const NAME_COLS = 31;
const NAME_ROWS = 7;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => String(Math.round(n * 100) / 100);
const delayAttr = (d) => (d ? ` style="animation-delay:${num(d)}s"` : '');

const BASE_CSS = `text{font-family:"JBM",monospace}
.pop,.fade,.settle,.drop,.flip,.draw,.sweep{animation-duration:12s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:ease-in-out}
.pop{animation-name:pop;transform-box:fill-box;transform-origin:center}
.fade{animation-name:fade}
.settle{animation-name:settle}
.drop{animation-name:drop}
.flip{animation-name:flip;transform-box:fill-box;transform-origin:center}
.draw{animation-name:draw}
.sweep{animation-name:sweep}
@keyframes pop{0%{opacity:0;transform:scale(.3)}6%,86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.3)}}
@keyframes fade{0%{opacity:0}6%,86%{opacity:1}92%,100%{opacity:0}}
@keyframes settle{0%{opacity:0}6%,20%{opacity:1}30%,100%{opacity:0}}
@keyframes drop{0%{opacity:0;transform:translateY(-40px)}6%,86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-40px)}}
@keyframes flip{0%{opacity:0;transform:rotateX(90deg)}8%,86%{opacity:1;transform:rotateX(0)}92%,100%{opacity:0;transform:rotateX(-90deg)}}
@keyframes draw{0%{stroke-dashoffset:1}12%,86%{stroke-dashoffset:0}92%,100%{stroke-dashoffset:1}}
@keyframes sweep{0%{opacity:0;transform:translateX(-620px)}4%{opacity:1}26%{opacity:1;transform:translateX(620px)}30%,100%{opacity:0;transform:translateX(620px)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}`;

const ICONS = Object.values(simpleIcons).filter((v) => v && typeof v === 'object' && v.slug && v.path);
const iconBySlug = (slug) => (slug ? ICONS.find((i) => i.slug === slug) ?? null : null);

function tone(hex, theme) {
  if (theme.name === 'light') return `#${hex}`;
  const n = parseInt(hex, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= 0.4) return `#${hex}`;
  const lift = (v) => Math.round(v + (255 - v) * 0.55).toString(16).padStart(2, '0');
  return `#${lift(r)}${lift(g)}${lift(b)}`;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = (line + ' ' + word).trim();
    if (next.length > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

class Card {
  constructor(w, h, theme) {
    this.w = w;
    this.h = h;
    this.theme = theme;
    this.body = [];
    this.chars = new Set([' ']);
  }

  raw(s) {
    this.body.push(s);
  }

  note(s) {
    for (const ch of s) this.chars.add(ch);
  }

  rect(x, y, w, h, o = {}) {
    const { rx = 0, fill = this.theme.card, stroke, cls = '', delay = 0, hidden = false } = o;
    this.raw(`<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${rx ? ` rx="${num(rx)}"` : ''} fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1"` : ''}${hidden ? ' opacity="0"' : ''}${cls ? ` class="${cls}"` : ''}${delayAttr(delay)}/>`);
  }

  circle(x, y, r, o = {}) {
    const { fill = this.theme.text, cls = '', delay = 0 } = o;
    this.raw(`<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${delayAttr(delay)}/>`);
  }

  runs(x, y, list, o = {}) {
    const { size = 15, anchor = 'start', cls = '', delay = 0, fill = this.theme.text, weight } = o;
    const inner = list.map((r) => {
      this.note(r.t);
      const attrs = `${r.fill ? ` fill="${r.fill}"` : ''}${r.weight ? ` font-weight="${r.weight}"` : ''}`;
      return `<tspan${attrs}>${esc(r.t)}</tspan>`;
    }).join('');
    this.raw(`<text x="${num(x)}" y="${num(y)}" font-size="${num(size)}" fill="${fill}" text-anchor="${anchor}"${weight ? ` font-weight="${weight}"` : ''} xml:space="preserve"${cls ? ` class="${cls}"` : ''}${delayAttr(delay)}>${inner}</text>`);
  }

  text(x, y, str, o = {}) {
    this.runs(x, y, [{ t: str }], o);
  }

  icon(x, y, size, o = {}) {
    const { slug, line, cls = '', delay = 0 } = o;
    const t = this.theme;
    const ic = iconBySlug(slug);
    let inner;
    if (ic) {
      inner = `<path d="${ic.path}" fill="${tone(ic.hex, t)}"/>`;
    } else if (line === 'sql') {
      inner = `<g fill="none" stroke="${t.text}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></g>`;
    } else if (line === 'terminal') {
      inner = `<g fill="none" stroke="${t.text}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/></g>`;
    } else if (line === 'code') {
      inner = `<g fill="none" stroke="${t.text}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></g>`;
    } else if (line === 'linkedin') {
      inner = `<g fill="none" stroke="${t.text}" stroke-width="1.6" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-7M12 13c0-1.7 1.3-3 3-3s3 1.3 3 3v4"/></g>`;
    } else if (line === 'globe') {
      inner = `<g fill="none" stroke="${t.text}" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></g>`;
    } else {
      inner = `<g fill="none" stroke="${t.text}" stroke-width="1.6"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></g>`;
    }
    this.raw(`<g${cls ? ` class="${cls}"` : ''}${delayAttr(delay)}><g transform="translate(${num(x)} ${num(y)}) scale(${num(size / 24)})">${inner}</g></g>`);
  }

  async toSvg(label, fontBuffer) {
    const font = await subsetFont(fontBuffer, [...this.chars].join(''), { targetFormat: 'woff2' });
    const css = `@font-face{font-family:"JBM";src:url(data:font/woff2;base64,${Buffer.from(font).toString('base64')}) format("woff2");}\n${BASE_CSS}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(label)}">\n<title>${esc(label)}</title>\n<style>\n${css}\n</style>\n${this.body.join('\n')}\n</svg>\n`;
  }
}

function validateSvg(svg, name) {
  const errors = [];
  const parser = new DOMParser({
    onError: (level, msg) => {
      if (level !== 'warning') errors.push(msg);
    }
  });
  const doc = parser.parseFromString(svg, 'image/svg+xml');
  if (errors.length) throw new Error(`${name}: invalid SVG: ${errors[0]}`);
  if (doc.documentElement.nodeName !== 'svg') throw new Error(`${name}: root element is not <svg>`);
  if (/<script/i.test(svg)) throw new Error(`${name}: contains <script>`);
  if (/\son[a-z]+\s*=/i.test(svg)) throw new Error(`${name}: contains an event handler attribute`);
}

function nameMask() {
  const mask = Array.from({ length: NAME_ROWS }, () => Array(NAME_COLS).fill(false));
  for (const [ch, x0] of NAME_AT) {
    NAME_GLYPHS[ch].forEach((row, r) => {
      [...row].forEach((px, k) => {
        if (px === '#') mask[r][x0 + k] = true;
      });
    });
  }
  return mask;
}

function buildHeader(c, ctx) {
  const t = c.theme;
  for (let r = 0; r < 40; r++) {
    for (let k = 0; k < 40; k++) {
      const x = 40 + k * 9;
      const y = 30 + r * 9;
      const v = ctx.photo ? ctx.photo[r * 40 + k] : -1;
      if (v < 0) {
        c.rect(x, y, 8, 8, { rx: 1.5, fill: t.levels[0] });
      } else {
        c.rect(x, y, 8, 8, { rx: 1.5, fill: t.face[Math.min(6, Math.floor(v * 7))], cls: 'pop', delay: (r + k) * 0.025 });
      }
    }
  }

  const GX = 542;
  const GY = 90;
  const P = 20;
  const S = 16;
  const lit = nameMask();
  const rnd = rng(31);
  for (let r = 0; r < NAME_ROWS; r++) {
    for (let k = 0; k < NAME_COLS; k++) {
      const q = rnd();
      const lvl = q < 0.95 ? 0 : 1;
      const x = GX + k * P;
      const y = GY + r * P;
      if (lit[r][k]) {
        c.rect(x, y, S, S, { rx: 3, fill: t.levels[lvl], cls: 'pop', delay: rnd() * 0.6 });
        c.rect(x, y, S, S, { rx: 3, fill: t.levels[4], cls: 'fade', delay: 1.2 + k * 0.045 });
      } else {
        c.rect(x, y, S, S, { rx: 3, fill: t.levels[lvl], cls: 'settle', delay: rnd() * 0.6, hidden: true });
      }
    }
  }
  c.raw(`<defs><linearGradient id="glow" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs>`);
  c.rect(GX, GY, NAME_COLS * P - 4, NAME_ROWS * P - 4, { fill: 'url(#glow)', cls: 'sweep', delay: 2.4 });

  const lines = wrap(ctx.cfg.role, 60);
  lines.forEach((line, i) => c.text(GX, 292 + i * 26, line, { size: 18, cls: 'fade', delay: 2.6 + i * 0.2 }));
  c.text(GX, 292 + lines.length * 26 + 14, ctx.cfg.location, { size: 16, fill: t.sub, cls: 'fade', delay: 3.0 });
}

function buildAbout(c, ctx) {
  const t = c.theme;
  const commits = ctx.cfg.about;
  const top = 110;
  const gap = 44;
  c.raw(`<line x1="0" y1="44" x2="1280" y2="44" stroke="${t.border}" stroke-width="1"/>`);
  [26, 46, 66].forEach((x) => c.circle(x, 22, 5, { fill: t.levels[2] }));
  c.text(92, 27, 'git log --graph --oneline --decorate', { size: 14, fill: t.sub });

  const last = top + (commits.length - 1) * gap;
  c.raw(`<path d="M60 ${top} V${last}" fill="none" stroke="${t.levels[3]}" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1" class="draw"/>`);
  commits.forEach((cm, i) => {
    const y = top + i * gap;
    const d = 0.2 + i * 0.45;
    const hash = createHash('sha1').update(`${cm.message}|${cm.when}`).digest('hex').slice(0, 7);
    c.circle(60, y, 7, { fill: t.levels[4], cls: 'pop', delay: d });
    const runs = [{ t: hash, fill: t.levels[4] }, { t: '  ' }];
    if (i === 0) runs.push({ t: '(HEAD -> main)', fill: t.levels[4], weight: 700 }, { t: '  ' });
    runs.push({ t: cm.message });
    c.runs(100, y + 5, runs, { size: 15, cls: 'fade', delay: d });
    c.text(1220, y + 5, cm.when, { size: 14, fill: t.sub, anchor: 'end', cls: 'fade', delay: d });
  });

  const base = last + 30;
  c.raw(`<line x1="24" y1="${base}" x2="1256" y2="${base}" stroke="${t.border}" stroke-width="1"/>`);
  c.text(60, base + 32, 'CURRENTLY WORKING ON', { size: 13, weight: 700, fill: t.levels[4], cls: 'fade', delay: 1.6 });
  Object.entries(ctx.cfg.currently).forEach(([heading, items], i) => {
    const x = 60 + i * 300;
    const d = 1.8 + i * 0.15;
    c.text(x, base + 66, heading, { size: 14, weight: 700, cls: 'fade', delay: d });
    items.forEach((item, j) => {
      c.runs(x, base + 90 + j * 22, [{ t: '> ', fill: t.levels[4] }, { t: item, fill: t.text }], { size: 13, cls: 'fade', delay: d + 0.1 + j * 0.1 });
    });
  });
}

function aboutHeight(commitCount) {
  const base = 110 + (commitCount - 1) * 44 + 30;
  return base + 134 + 30;
}

function buildStack(c, ctx) {
  const t = c.theme;
  const TS = 112;
  const G = 12;
  const X0 = 31;
  c.text(X0, 38, 'stack', { size: 16, fill: t.sub });
  let idx = 0;
  let y = 60;
  for (const [category, items] of Object.entries(ctx.cfg.stack)) {
    c.text(X0, y + 14, category.toUpperCase(), { size: 13, weight: 700, fill: t.levels[4], cls: 'fade', delay: idx * 0.12 });
    const rowY = y + 28;
    items.forEach((it, i) => {
      const x = X0 + i * (TS + G);
      const d = idx * 0.12;
      idx += 1;
      c.rect(x, rowY, TS, TS, { rx: 12, fill: t.levels[0], cls: 'flip', delay: d });
      c.icon(x + TS / 2 - 22, rowY + 18, 44, { slug: it.icon, line: it.line, cls: 'flip', delay: d + 0.05 });
      c.text(x + TS / 2, rowY + TS - 16, it.name, { size: 13, anchor: 'middle', cls: 'flip', delay: d + 0.05 });
    });
    y = rowY + TS + 26;
  }
}

function blocksFor(n) {
  return n > 0 ? Math.max(1, Math.round(Math.log2(n + 1))) : 0;
}

function buildStats(c, ctx) {
  const t = c.theme;
  c.text(24, 38, 'stats', { size: 16, weight: 700 });
  if (ctx.sample) c.text(606, 38, 'Sample data', { size: 12, fill: t.sub, anchor: 'end' });
  const items = [
    ['commits', ctx.stats.commits],
    ['PRs', ctx.stats.prs],
    ['issues', ctx.stats.issues],
    ['stars', ctx.stats.stars],
    ['repos', ctx.stats.repos]
  ];
  const BASE = 262;
  const AVAIL = 180;
  const maxBlocks = Math.max(1, ...items.map(([, n]) => blocksFor(n)));
  const pitch = Math.min(44, Math.floor(AVAIL / maxBlocks));
  const size = pitch - 5;
  items.forEach(([label, n], i) => {
    const cx = 40 + (i + 0.5) * 118;
    const b = blocksFor(n);
    const d0 = i * 0.12;
    for (let k = 0; k < b; k++) {
      c.rect(cx - size / 2, BASE - (k + 1) * pitch + (pitch - size), size, size, { rx: 3, fill: t.levels[3], cls: 'drop', delay: d0 + k * 0.08 });
    }
    const topY = b ? BASE - (b - 1) * pitch - size - 10 : BASE - 10;
    c.text(cx, topY, n.toLocaleString('en-US'), { size: 18, weight: 700, anchor: 'middle', cls: 'fade', delay: d0 + b * 0.08 + 0.2 });
    c.text(cx, BASE + 24, label, { size: 13, fill: t.sub, anchor: 'middle', cls: 'fade', delay: 0.3 + d0 });
  });
  c.raw(`<line x1="40" y1="${BASE + 1}" x2="610" y2="${BASE + 1}" stroke="${t.border}" stroke-width="1"/>`);
}

function buildLanguages(c, ctx) {
  const t = c.theme;
  c.text(24, 38, 'languages', { size: 16, weight: 700 });
  if (ctx.sample) c.text(606, 38, 'Sample data', { size: 12, fill: t.sub, anchor: 'end' });
  for (let r = 0; r < 10; r++) {
    for (let k = 0; k < 10; k++) {
      const i = r * 10 + k;
      const x = 40 + k * 22;
      const y = 70 + r * 22;
      c.rect(x, y, 18, 18, { rx: 3, fill: t.levels[0] });
      c.rect(x, y, 18, 18, { rx: 3, fill: ctx.squares[i], cls: 'pop', delay: i * 0.025 });
    }
  }
  ctx.langs.forEach((l, i) => {
    const y = 96 + i * 30;
    const d = 0.4 + i * 0.15;
    c.circle(306, y - 5, 6, { fill: l.color, cls: 'fade', delay: d });
    c.text(322, y, l.name, { size: 15, cls: 'fade', delay: d });
    c.text(606, y, `${l.pct}%`, { size: 15, fill: t.sub, anchor: 'end', cls: 'fade', delay: d });
  });
  c.text(306, 302, 'each square = 1%', { size: 12, fill: t.sub });
}

function buildStreak(c, ctx) {
  const t = c.theme;
  const days = ctx.days;
  const P = 14;
  const S = 11;
  const X0 = 40;
  const Y0 = 92;
  const { best, cur } = ctx.streaks;
  c.text(40, 40, 'contributions, last year', { size: 16, weight: 700 });
  if (ctx.sample) c.text(1240, 40, 'Sample data', { size: 12, fill: t.sub, anchor: 'end' });

  const plural = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  let lastMonth = -1;
  let lastLabelCol = -10;
  days.forEach((d, i) => {
    const col = Math.floor((i + ctx.startDow) / 7);
    const row = (i + ctx.startDow) % 7;
    const x = X0 + col * P;
    const y = Y0 + row * P;
    c.rect(x, y, S, S, { rx: 2, fill: t.levels[d.level], cls: 'pop', delay: col * 0.02 });
    if (best.len && i >= best.start && i <= best.end) {
      c.rect(x, y, S, S, { rx: 2, fill: t.levels[4], cls: 'fade', delay: 0.8 + (i - best.start) * 0.12 });
    }
    const month = new Date(`${d.date}T00:00:00Z`).getUTCMonth();
    if (month !== lastMonth) {
      lastMonth = month;
      if (col - lastLabelCol >= 3) {
        c.text(X0 + col * P, Y0 + 7 * P + 14, MONTHS[month], { size: 12, fill: t.sub, cls: 'fade', delay: 0.2 });
        lastLabelCol = col;
      }
    }
  });

  const panel = [
    { label: 'total contributions', value: ctx.total.toLocaleString('en-US'), sub: `${fmtDate(days[0].date)} to ${fmtDate(days[days.length - 1].date)}` },
    { label: 'current streak', value: plural(cur.len), sub: cur.len ? `${fmtDate(days[cur.start].date)} to ${fmtDate(days[cur.end].date)}` : 'no active streak' },
    { label: 'longest streak', value: plural(best.len), sub: best.len ? `${fmtDate(days[best.start].date)} to ${fmtDate(days[best.end].date)}` : 'no streak yet' }
  ];
  panel.forEach((p, i) => {
    const Y = 64 + i * 66;
    const d = 1.0 + i * 0.25;
    c.text(840, Y, p.label, { size: 13, fill: t.sub, cls: 'fade', delay: d });
    c.text(840, Y + 30, p.value, { size: 26, weight: 700, cls: 'fade', delay: d + 0.1 });
    c.text(840, Y + 50, p.sub, { size: 13, fill: t.sub, cls: 'fade', delay: d + 0.2 });
  });
}

function buildProjectsHeading(c) {
  const t = c.theme;
  c.text(40, 58, 'projects', { size: 28, weight: 700, cls: 'fade' });
  c.text(40, 88, 'selected repositories', { size: 15, fill: t.sub, cls: 'fade', delay: 0.2 });
  for (let i = 0; i < 12; i++) {
    c.rect(860 + i * 28, 40, 20, 20, { rx: 3, fill: t.levels[[1, 2, 3, 4][i % 4]], cls: 'pop', delay: i * 0.06 });
  }
}

function buildProject(c, ctx, i) {
  const t = c.theme;
  const p = ctx.cfg.projects[i];
  const primary = p.language.split('/')[0].trim();
  c.rect(24, 24, 14, 14, { rx: 3, fill: t.levels[4], cls: 'pop', delay: 0.1 });
  c.text(50, 38, p.name, { size: 20, weight: 700, cls: 'fade', delay: 0.2 });
  wrap(p.description, 64).forEach((line, j) => c.text(24, 74 + j * 21, line, { size: 14, cls: 'fade', delay: 0.4 + j * 0.1 }));
  c.circle(30, 146, 6, { fill: LANG_COLORS[primary] ?? OTHER_COLOR, cls: 'fade', delay: 0.6 });
  c.text(44, 151, p.language, { size: 14, fill: t.sub, cls: 'fade', delay: 0.6 });
  let x = 24;
  p.tags.forEach((tag, j) => {
    const w = tag.length * 7.8 + 22;
    const d = 0.8 + j * 0.12;
    c.rect(x, 170, w, 26, { rx: 5, fill: t.levels[0], stroke: t.border, cls: 'pop', delay: d });
    c.text(x + 11, 188, tag, { size: 13, fill: t.levels[4], cls: 'fade', delay: d });
    x += w + 10;
  });
}

function buildLink(c, ctx, i) {
  const l = ctx.cfg.links[i];
  c.icon(26, 22, 36, { slug: l.icon, line: l.line, cls: 'pop', delay: 0.1 });
  c.text(84, 56, l.label, { size: 18, weight: 700, cls: 'fade', delay: 0.3 });
}

function buildFooter(c) {
  const t = c.theme;
  c.runs(40, 52, [{ t: '$ ', fill: t.sub }, { t: 'git push origin main' }], { size: 20, weight: 700 });
  for (let i = 0; i < 40; i++) {
    const x = 40 + i * 28;
    c.rect(x, 80, 22, 22, { rx: 3, fill: t.levels[0] });
    c.rect(x, 80, 22, 22, { rx: 3, fill: t.levels[3], cls: 'pop', delay: 0.2 + i * 0.05 });
  }
  c.text(40, 144, 'Everything up-to-date', { size: 18, fill: t.levels[4], cls: 'fade', delay: 2.9 });
}

export function makeSpecs(cfg) {
  return [
    {
      id: 'header', w: 1280, h: 420, build: buildHeader,
      alt: `${cfg.name}: a photo drawn as squares, a pixel-art name, ${cfg.role}, ${cfg.location}`
    },
    {
      id: 'about', w: 1280, h: aboutHeight(cfg.about.length), build: buildAbout,
      alt: `About, as a git log: ${cfg.about.map((a) => a.message).join('; ')}`
    },
    {
      id: 'stack', w: 1280, h: 548, build: buildStack,
      alt: `Stack: ${Object.entries(cfg.stack).map(([k, v]) => `${k}: ${v.map((s) => s.name).join(', ')}`).join('. ')}`
    },
    {
      id: 'stats', w: 630, h: 320, build: buildStats,
      alt: 'Stats: commits, pull requests, issues, stars and repositories as stacked blocks on a log scale'
    },
    {
      id: 'languages', w: 630, h: 320, build: buildLanguages,
      alt: 'Languages: share of code by language, one square per percent'
    },
    {
      id: 'streak', w: 1280, h: 260, build: buildStreak,
      alt: 'Contribution graph for the last year, with the longest streak highlighted, and total, current and longest streak'
    },
    {
      id: 'projects-heading', w: 1280, h: 120, build: buildProjectsHeading,
      alt: 'Projects'
    },
    ...cfg.projects.map((p, i) => ({
      id: `project-${i}`, w: 630, h: 212, build: buildProject, arg: i, href: p.url,
      alt: `${p.name}: ${p.description} Language: ${p.language}. Tags: ${p.tags.join(', ')}.`
    })),
    ...cfg.links.map((l, i) => ({
      id: `link-${i}`, w: 320, h: 96, build: buildLink, arg: i, href: l.url,
      alt: `${l.label}`
    })),
    {
      id: 'footer', w: 1280, h: 170, build: buildFooter,
      alt: 'git push origin main, with a bar of squares filling up, then Everything up-to-date'
    }
  ];
}

export function makeRows(cfg) {
  const chunks = [];
  const projectIds = cfg.projects.map((_, i) => `project-${i}`);
  for (let i = 0; i < projectIds.length; i += 2) chunks.push(projectIds.slice(i, i + 2));
  return [
    { width: '100%', items: ['header'] },
    { width: '100%', items: ['about'] },
    { width: '100%', items: ['stack'] },
    { width: '49%', items: ['stats', 'languages'] },
    { width: '100%', items: ['streak'] },
    { width: '100%', items: ['projects-heading'] },
    ...chunks.map((items) => ({ width: '49%', items })),
    { width: `${Math.floor(94 / cfg.links.length)}%`, items: cfg.links.map((_, i) => `link-${i}`) },
    { width: '100%', items: ['footer'] }
  ];
}

export function cardHtml(spec, width, mode) {
  const light = `profile/cards/${spec.id}-light.svg`;
  const dark = `profile/cards/${spec.id}-dark.svg`;
  const alt = esc(spec.alt);
  let img;
  if (mode === 'picture') {
    img = `<picture>\n    <source media="(prefers-color-scheme: dark)" srcset="${dark}">\n    <img alt="${alt}" src="${light}" width="${width}">\n  </picture>`;
  } else if (mode === 'object-light' || mode === 'object-dark') {
    const src = mode === 'object-dark' ? dark : light;
    img = `<object type="image/svg+xml" data="${src}" aria-label="${alt}" style="width:${width};aspect-ratio:${spec.w}/${spec.h};display:inline-block;vertical-align:top"></object>`;
  } else {
    img = `<img alt="${alt}" src="${mode === 'dark' ? dark : light}" width="${width}">`;
  }
  return spec.href ? `<a href="${esc(spec.href)}">${img}</a>` : img;
}

function readmeText(specs, rows) {
  const byId = new Map(specs.map((s) => [s.id, s]));
  const blocks = rows.map((row) => `<p align="center">\n${row.items.map((id) => cardHtml(byId.get(id), row.width, 'picture')).join('\n')}\n</p>`);
  return `<!-- Generated by profile/render.mjs. Edit profile/config.json, then run npm run render. -->\n<div align="center">\n\n${blocks.join('\n\n')}\n\n</div>\n`;
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

function levelOf(count) {
  if (count === 0) return 0;
  if (count <= 3) return 1;
  if (count <= 6) return 2;
  if (count <= 9) return 3;
  return 4;
}

function streaks(days) {
  let best = { len: 0, start: 0, end: 0 };
  let run = 0;
  days.forEach((d, i) => {
    if (d.count > 0) {
      run += 1;
      if (run > best.len) best = { len: run, start: i - run + 1, end: i };
    } else {
      run = 0;
    }
  });
  const end = days[days.length - 1].count === 0 ? days.length - 2 : days.length - 1;
  let s = end;
  while (s >= 0 && days[s].count > 0) s -= 1;
  const cur = { len: end - s, start: s + 1, end };
  return { best, cur };
}

function languageShares(list) {
  const sorted = [...list].sort((a, b) => b.size - a.size);
  const top = sorted.slice(0, 6);
  const rest = sorted.slice(6).reduce((sum, l) => sum + l.size, 0);
  const items = top.map((l) => ({ name: l.name, color: l.color ?? LANG_COLORS[l.name] ?? OTHER_COLOR, size: l.size }));
  if (rest > 0) items.push({ name: 'Other', color: OTHER_COLOR, size: rest });
  const total = items.reduce((sum, i) => sum + i.size, 0);
  const exact = items.map((i) => (i.size / total) * 100);
  const counts = exact.map(Math.floor);
  const left = 100 - counts.reduce((sum, n) => sum + n, 0);
  exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac)
    .slice(0, left)
    .forEach(({ i }) => { counts[i] += 1; });
  return items.map((it, i) => ({ name: it.name, color: it.color, pct: counts[i] })).filter((l) => l.pct > 0);
}

function sampleData() {
  const rand = rng(20261217);
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const days = [];
  for (let i = 364; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - i);
    const r = rand();
    const count = r < 0.3 ? 0 : 1 + Math.floor(rand() * rand() * 15);
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  return {
    stats: { commits: 214, prs: 9, issues: 4, stars: 12, repos: 7 },
    languages: [
      { name: 'Python', size: 46, color: '#3572A5' },
      { name: 'Java', size: 18, color: '#B07219' },
      { name: 'C++', size: 12, color: '#F34B7D' },
      { name: 'JavaScript', size: 10, color: '#F1E05A' },
      { name: 'Shell', size: 6, color: '#89E051' },
      { name: 'HTML', size: 5, color: '#E34C26' },
      { name: 'Other', size: 3, color: OTHER_COLOR }
    ],
    calendar: { days }
  };
}

async function loadPhoto(photoCfg) {
  const file = path.join(ROOT, photoCfg.file);
  if (!existsSync(file)) {
    console.warn(`No photo at ${photoCfg.file}. The header face will be empty.`);
    return null;
  }
  const upright = await sharp(file).rotate().toBuffer();
  const rotated = photoCfg.rotate ? await sharp(upright).rotate(photoCfg.rotate).toBuffer() : upright;
  const { width, height } = await sharp(rotated).metadata();
  const c = photoCfg.crop;
  const size = 40;
  const pixels = await sharp(rotated)
    .extract({
      left: Math.round(c.left * width),
      top: Math.round(c.top * height),
      width: Math.round(c.width * width),
      height: Math.round(c.height * height)
    })
    .grayscale()
    .resize(size, size, { fit: 'fill' })
    .raw()
    .toBuffer();
  const { rx, ry } = photoCfg.mask;
  const inside = [];
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < size * size; i++) {
    const r = Math.floor(i / size);
    const k = i % size;
    const dx = ((k + 0.5) / size - 0.5) / rx;
    const dy = ((r + 0.5) / size - 0.5) / ry;
    const isIn = dx * dx + dy * dy <= 1;
    inside.push(isIn);
    if (isIn) {
      lo = Math.min(lo, pixels[i]);
      hi = Math.max(hi, pixels[i]);
    }
  }
  return Array.from({ length: size * size }, (_, i) => (inside[i] ? (pixels[i] - lo) / (hi - lo || 1) : -1));
}

async function prepare() {
  const real = existsSync(DATA_FILE) ? JSON.parse(readFileSync(DATA_FILE, 'utf8')) : null;
  const data = real ?? sampleData();
  const sample = !real;
  if (sample) console.warn('No profile/data/github.json found. Cards use sample data and are labelled.');
  const days = data.calendar.days.map((d) => ({ ...d, level: levelOf(d.count) }));
  const startDow = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const langs = languageShares(data.languages);
  const squares = langs.flatMap((l) => Array(l.pct).fill(l.color));
  return {
    cfg: CONFIG,
    sample,
    stats: data.stats,
    days,
    startDow,
    total: days.reduce((sum, d) => sum + d.count, 0),
    streaks: streaks(days),
    langs,
    squares,
    photo: await loadPhoto(CONFIG.photo),
    fontBuffer: await readFile(FONT_FILE)
  };
}

export async function renderAll() {
  const ctx = await prepare();
  const specs = makeSpecs(CONFIG);
  await mkdir(CARDS_DIR, { recursive: true });
  for (const spec of specs) {
    for (const theme of [THEMES.light, THEMES.dark]) {
      const card = new Card(spec.w, spec.h, theme);
      card.rect(0.5, 0.5, spec.w - 1, spec.h - 1, { rx: 16, stroke: theme.border });
      spec.build(card, ctx, spec.arg);
      const svg = await card.toSvg(spec.alt, ctx.fontBuffer);
      validateSvg(svg, `${spec.id}-${theme.name}`);
      await writeFile(path.join(CARDS_DIR, `${spec.id}-${theme.name}.svg`), svg);
    }
  }
  await writeFile(path.join(ROOT, 'README.md'), readmeText(specs, makeRows(CONFIG)));
  console.log(`Rendered ${specs.length} cards in light and dark, and wrote README.md`);
  return { ctx, specs, rows: makeRows(CONFIG) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await renderAll();
}
