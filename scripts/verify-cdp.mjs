#!/usr/bin/env node
/**
 * verify-cdp.mjs — 用无头 Chrome + 原生 CDP（Node 内置 WebSocket，无第三方依赖）对部署页/本地 serve 做真帧验证。
 *
 * 采集：
 *  - 亮/暗 × hybrid/liquid/frosted × 1280x900 与 390x844 截图；
 *  - 同状态重复截图（供 verify-pixels.py 做确定性基线）；
 *  - console error / pageerror / HTTP >=400 / 请求失败；
 *  - 横向溢出（documentElement.scrollWidth vs innerWidth、NSH 滚动容器）；
 *  - 交互：表面切换、外观切换、GlassTabs/GlassSwitch/GlassButtonGroup/GlassButton、Dialog 打开与 Esc 关闭、底图切换；
 *  - GlassButton 悬停 / 按住 / 松开过程帧（胶片条素材）。
 *
 * 用法：
 *   node scripts/verify-cdp.mjs [--url URL] [--out-dir DIR] [--viewports 1280x900,390x844] [--chrome /usr/bin/google-chrome]
 * 退出码：0 全部通过；1 有错误（页面报错/404/溢出/交互失败/截图失败）。
 * 注意：无头 Chrome 的 WebGL 走 SwiftShader 软件渲染；用于视觉与交互验证，不用于评估真机帧率。
 */
import { spawn } from 'node:child_process';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = { url: 'https://proto.eeerr.cc/nsh-glass/', outDir: null, viewports: '1280x900,390x844', chrome: '/usr/bin/google-chrome' };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url') opt.url = args[++i];
  else if (args[i] === '--out-dir') opt.outDir = args[++i];
  else if (args[i] === '--viewports') opt.viewports = args[++i];
  else if (args[i] === '--chrome') opt.chrome = args[++i];
  else if (args[i] === '-h' || args[i] === '--help') { console.log('usage: node scripts/verify-cdp.mjs [--url URL] [--out-dir DIR] [--viewports 1280x900,390x844]'); process.exit(0); }
  else { console.error('unknown arg', args[i]); process.exit(2); }
}
const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const outDir = path.resolve(ROOT, opt.outDir ?? `docs/verification/cdp-${ts}`);
fs.mkdirSync(outDir, { recursive: true });
const viewports = opt.viewports.split(',').map((s) => {
  const [w, h] = s.split('x').map(Number);
  if (!w || !h) throw new Error('bad viewport ' + s);
  return { width: w, height: h };
});


// ── 截图 PNG 解码与 WCAG 对比度（用于实际渲染像素校验，不依赖第三方库）──
function decodePng(buf) {
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8 || ![0, 2, 4, 6].includes(colorType)) throw new Error(`unsupported PNG bitDepth=${bitDepth} colorType=${colorType}`);
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  let off = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[off++];
    const row = raw.subarray(off, off + stride);
    off += stride;
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = row[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (v + pr) & 255;
      }
      cur[x] = v;
    }
    for (let x = 0; x < width; x++) {
      const si = x * channels;
      const di = (y * width + x) * 4;
      if (channels === 4) { out[di] = cur[si]; out[di + 1] = cur[si + 1]; out[di + 2] = cur[si + 2]; out[di + 3] = cur[si + 3]; }
      else if (channels === 3) { out[di] = cur[si]; out[di + 1] = cur[si + 1]; out[di + 2] = cur[si + 2]; out[di + 3] = 255; }
      else if (channels === 2) { out[di] = out[di + 1] = out[di + 2] = cur[si]; out[di + 3] = cur[si + 1]; }
      else { out[di] = out[di + 1] = out[di + 2] = cur[si]; out[di + 3] = 255; }
    }
    prev = cur;
  }
  return { width, height, data: out };
}
function parseCssColor(value) {
  const v = String(value).trim();
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3) return [parts[0], parts[1], parts[2], parts.length >= 4 ? parts[3] : 1];
  }
  const h = v.match(/^#([0-9a-fA-F]{3,8})$/);
  if (h) {
    let x = h[1];
    if (x.length === 3) x = x.split('').map((c) => c + c).join('');
    const a = x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1;
    return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), a];
  }
  throw new Error('cannot parse color: ' + v);
}
function compositeRgb(fg, bg) {
  const a = fg[3] ?? 1;
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
}
function relativeLuminance(rgb) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}
function contrastRatio(fg, bg) {
  const f = relativeLuminance(compositeRgb(fg, bg));
  const b = relativeLuminance(bg);
  const hi = Math.max(f, b), lo = Math.min(f, b);
  return (hi + 0.05) / (lo + 0.05);
}
const TOKEN_VARS = JSON.parse(fs.readFileSync(path.join(ROOT, 'theme.tokens.json'), 'utf8')).cssVars;
const EXPECTED_FOOTER_COLOR = { light: TOKEN_VARS.light['glass-text'], dark: TOKEN_VARS.dark['glass-text'] };
const colorKey = (value) => {
  const c = parseCssColor(value);
  return `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`;
};
const sameColor = (a, b) => colorKey(a) === colorKey(b);
function minContrastInRect(img, rect, fg) {
  const x0 = Math.max(0, Math.floor(rect[0]));
  const y0 = Math.max(0, Math.floor(rect[1]));
  const x1 = Math.min(img.width, Math.ceil(rect[0] + rect[2]));
  const y1 = Math.min(img.height, Math.ceil(rect[1] + rect[3]));
  let min = Infinity, worstBg = null, worstAt = null;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4;
      const bg = [img.data[i], img.data[i + 1], img.data[i + 2]];
      const r = contrastRatio(fg, bg);
      if (r < min) { min = r; worstBg = bg; worstAt = [x, y]; }
    }
  }
  return { ratio: min, bg: worstBg, at: worstAt };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromeBin = fs.existsSync(opt.chrome) ? opt.chrome : 'google-chrome';
const port = 9400 + Math.floor(Math.random() * 400);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nsh-glass-cdp-'));
const chrome = spawn(chromeBin, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`,
  '--no-first-run', '--disable-extensions', '--hide-scrollbars',
  `--window-size=${viewports[0].width},${viewports[0].height}`, 'about:blank',
], { stdio: 'ignore' });

let ws;
const screencastFrames = [];
const report = {
  timestamp: new Date().toISOString(),
  command: `node scripts/verify-cdp.mjs --url ${opt.url}${opt.outDir ? ' --out-dir ' + opt.outDir : ''} --viewports ${opt.viewports}`,
  url: opt.url,
  chrome: null,
  renderer: null,
  viewports,
  checks: [],
  screenshots: [],
  pressFrames: [],
  errors: [],
  warnings: [],
  interactions: {},
  overflow: [],
  footerContrast: [],
  gbuttonTheme: [],
  renderContrast: [],
  backdropBar: [],
  focusStops: { light: [], dark: [] },
  hitTargets: [],
  ok: false,
};

function check(name, pass, detail) {
  report.checks.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  let version = null;
  for (let i = 0; i < 80; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(100); }
  }
  if (!version) throw new Error('Chrome CDP 未就绪');
  report.chrome = version.Browser;
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });

  let seq = 0;
  const pending = new Map();
  let phase = 'init';
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      return;
    }
    if (msg.method === 'Page.screencastFrame') {
      screencastFrames.push({ data: msg.params.data, metadata: msg.params.metadata });
      send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      report.errors.push({ phase, kind: 'pageerror', text: d.exception?.description ?? d.text });
    } else if (msg.method === 'Runtime.consoleAPICalled' && (msg.params.type === 'error' || msg.params.type === 'assert')) {
      report.errors.push({ phase, kind: 'console.' + msg.params.type, text: msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ') });
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      report.errors.push({ phase, kind: 'log.error', text: msg.params.entry.text, url: msg.params.entry.url });
    } else if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
      report.errors.push({ phase, kind: 'http', status: msg.params.response.status, url: msg.params.response.url });
    } else if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) {
      report.errors.push({ phase, kind: 'network-failed', text: msg.params.errorText, url: msg.params.requestId });
    }
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const screenshot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(outDir, name);
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    const stat = fs.statSync(file);
    report.screenshots.push({ name, bytes: stat.size, viewport: currentViewport });
    return file;
  };
  const captureClipImage = async (clip) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: Math.round(clip.x), y: Math.round(clip.y), width: Math.max(1, Math.round(clip.width)), height: Math.max(1, Math.round(clip.height)), scale: 1 } });
    const buf = Buffer.from(r.data, 'base64');
    return { buf, img: decodePng(buf) };
  };
  const captureViewportImage = async () => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    return decodePng(Buffer.from(r.data, 'base64'));
  };
  const ensureBarOpen = async () => {
    if (await hasLabel('展开底图栏')) {
      await pressLabel('展开底图栏', { scroll: false });
      await sleep(320);
    }
  };
  const measureLabelContrast = async (label) => {
    const info = await labelInfo(label);
    if (!info) throw new Error('measureLabelContrast missing: ' + label);
    await sleep(120);
    const meta = await evaluate(`(() => {
      const root = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify(label)});
      if (!root) return null;
      const spans = [...root.querySelectorAll('span')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim()));
      if (!spans.length) return null;
      const span = spans[0];
      const r = span.getBoundingClientRect();
      const cs = getComputedStyle(span);
      window.__measureHidden = spans.map((e) => [e, e.style.visibility]);
      for (const e of spans) e.style.visibility = 'hidden';
      return { color: cs.color, rect: { x: r.left, y: r.top, w: r.width, h: r.height }, text: (span.textContent || '').trim().slice(0, 32) };
    })()`);
    if (!meta) throw new Error('measureLabelContrast no span: ' + label);
    const x = Math.max(0, Math.floor(meta.rect.x));
    const y = Math.max(0, Math.floor(meta.rect.y));
    const right = Math.min(currentViewport.width, Math.ceil(meta.rect.x + meta.rect.w));
    const bottom = Math.min(currentViewport.height, Math.ceil(meta.rect.y + meta.rect.h));
    if (right - x < 1 || bottom - y < 1) {
      await evaluate(`(() => { for (const [e, v] of window.__measureHidden) e.style.visibility = v; return true; })()`);
      throw new Error('measureLabelContrast offscreen: ' + label);
    }
    const { img } = await captureClipImage({ x, y, width: right - x, height: bottom - y });
    await evaluate(`(() => { for (const [e, v] of window.__measureHidden) e.style.visibility = v; return true; })()`);
    const fg = parseCssColor(meta.color);
    const res = minContrastInRect(img, [0, 0, img.width, img.height], fg);
    return { label, text: meta.text, color: meta.color, minRatio: Number(res.ratio.toFixed(2)), worstBg: res.bg };
  };
  let currentViewport = viewports[0];

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  // 仅在 URL 带 nowebgl=1 时屏蔽 WebGL，用于验证无 shader 降级路径
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (String(type).startsWith('webgl') && location.search.includes('nowebgl')) return null;
        return orig.call(this, type, ...args);
      };
      if (typeof OffscreenCanvas !== 'undefined') {
        const origOff = OffscreenCanvas.prototype.getContext;
        OffscreenCanvas.prototype.getContext = function (type, ...args) {
          if (String(type).startsWith('webgl') && location.search.includes('nowebgl')) return null;
          return origOff.call(this, type, ...args);
        };
      }
    })();`,
  });

  const waitReady = async () => {
    for (let i = 0; i < 200; i++) {
      await sleep(100);
      const ready = await evaluate(`!!document.querySelector('[aria-label="确认操作"]') && document.querySelectorAll('canvas.nsh-shader').length > 0`);
      if (ready) { await sleep(900); return true; }
    }
    return false;
  };

  const labelInfo = (label) => evaluate(`(() => {
    const el = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify(label)});
    if (!el) return null;
    const sc = document.querySelector('.nsh-scroll');
    if (sc) {
      const r = el.getBoundingClientRect();
      if (r.top < 80 || r.bottom > innerHeight - 96) sc.scrollTop += (r.top - innerHeight / 2 + r.height / 2);
    }
    const r2 = el.getBoundingClientRect();
    return { x: r2.left + r2.width / 2, y: r2.top + r2.height / 2, left: r2.left, top: r2.top, width: r2.width, height: r2.height };
  })()`);

  const hasLabel = (label) => evaluate(`[...document.querySelectorAll('[aria-label]')].some((e) => e.getAttribute('aria-label') === ${JSON.stringify(label)})`);
  const hasLabelPrefix = (prefix) => evaluate(`[...document.querySelectorAll('[aria-label]')].some((e) => (e.getAttribute('aria-label') || '').startsWith(${JSON.stringify(prefix)}))`);
  const getLabels = (prefix) => evaluate(`[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).filter((s) => s && s.startsWith(${JSON.stringify(prefix)}))`);

  const hoverLabel = async (label, { scroll = true } = {}) => {
    let info;
    if (scroll) info = await labelInfo(label);
    else info = await evaluate(`(() => { const el = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify(label)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
    if (!info) throw new Error('找不到元素：' + label);
    await sleep(120);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: info.x, y: info.y });
    await sleep(60);
    return info;
  };
  const pressLabel = async (label, opts = {}) => {
    const info = await hoverLabel(label, opts);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: info.x, y: info.y, button: 'left', clickCount: 1 });
    await sleep(70);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: info.x, y: info.y, button: 'left', clickCount: 1 });
    await sleep(260);
    return info;
  };
  const resetScrollTop = async () => {
    await evaluate(`(() => { const sc = document.querySelector('.nsh-scroll'); if (sc) sc.scrollTop = 0; window.scrollTo(0, 0); return true; })()`);
    await sleep(300);
  };
  const appearanceSnapshot = () => evaluate(`(() => {
    const sc = document.querySelector('.nsh-scroll');
    const txt = sc ? sc.innerText : '';
    const m = txt.match(/外观状态 · (浅色|深色) \\/ 选择 (系统|浅色|深色)/);
    const el = document.querySelector('[data-testid="page-footer"]');
    return { status: m ? m[0] : null, footerColor: el ? getComputedStyle(el).color : null };
  })()`);
  const ensureAppearance = async (appearanceKey, appearanceLabel) => {
    const expected = EXPECTED_FOOTER_COLOR[appearanceKey];
    let last = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      await resetScrollTop();
      if (attempt < 3) {
        await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
      } else {
        await evaluate(`(() => { const el = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify('外观：' + appearanceLabel)}); if (el && el.click) el.click(); return true; })()`);
      }
      await sleep(320);
      last = await appearanceSnapshot();
      const statusOk = !!last.status && last.status.includes(`外观状态 · ${appearanceLabel} / 选择 ${appearanceLabel}`);
      const colorOk = !!last.footerColor && sameColor(last.footerColor, expected);
      if (statusOk && colorOk) return { ok: true, attempts: attempt + 1, expected, ...last };
    }
    return { ok: false, attempts: 4, expected, ...(last || {}) };
  };

  const clickAt = async (x, y, wait = 320) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(40);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(70);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(wait);
  };
  const sendKey = async (key, code, vk) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await sleep(40);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const switchRect = async (prefix) => evaluate(`(() => {
    const el = [...document.querySelectorAll('[role="switch"]')].find((e) => (e.getAttribute('aria-label') || '').startsWith(${JSON.stringify(prefix)}));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  const switchState = async (prefix) => {
    if (await hasLabel(`${prefix} · 开`)) return 'on';
    if (await hasLabel(`${prefix} · 关`)) return 'off';
    return '?';
  };
  const bodyHas = (text) => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
  const canvasCount = () => evaluate(`document.querySelectorAll('canvas.nsh-shader').length`);
  const overlayChecks = async (appearanceKey, appearanceLabel, vp) => {
    await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await resetScrollTop();
    await evaluate(`(() => { const sc = document.querySelector('.nsh-scroll'); if (sc) sc.scrollTop = sc.scrollHeight; return true; })()`);
    await sleep(450);
    const footer = await evaluate(`(() => {
      const f = document.querySelector('[data-testid="page-footer"]');
      const bar = document.querySelector('[data-testid="backdrop-bar"]');
      if (!f || !bar) return { missing: true };
      const fr = f.getBoundingClientRect();
      const br = bar.getBoundingClientRect();
      const cx = Math.min(innerWidth - 4, Math.max(4, fr.left + fr.width / 2));
      const cy = Math.min(innerHeight - 4, Math.max(4, fr.top + fr.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      return {
        fr: { top: fr.top, bottom: fr.bottom, left: fr.left, right: fr.right },
        br: { top: br.top, bottom: br.bottom },
        visible: fr.top >= 0 && fr.bottom <= innerHeight,
        aboveBar: fr.bottom <= br.top + 1,
        hitFooter: !!hit && (f === hit || f.contains(hit) || hit.contains(f)),
      };
    })()`);
    check(`[${vp.width}x${vp.height}/${appearanceKey}] 页脚最大滚动处完整可见且不被底栏遮挡`, !!(footer.visible && footer.aboveBar && footer.hitFooter), JSON.stringify(footer));
    await pressLabel('显示 Toast');
    await sleep(450);
    const toast = await evaluate(`(() => {
      const el = document.querySelector('[data-testid="toast-item"]');
      const bar = document.querySelector('[data-testid="backdrop-bar"]');
      if (!el) return { missing: true };
      const r = el.getBoundingClientRect();
      const br = bar ? bar.getBoundingClientRect() : null;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const hitText = hit ? (hit.textContent || '') : '';
      return {
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
        barTop: br ? br.top : null,
        visible: r.top >= 0 && r.bottom <= innerHeight && r.width > 40,
        aboveBar: br ? r.bottom <= br.top - 2 : true,
        hitInside: !!hit && (el === hit || el.contains(hit)),
        hitNotBar: br ? !(hit && (bar === hit || bar.contains(hit))) : true,
        hitText,
        text: el.textContent || '',
      };
    })()`);
    const toastOk = !toast.missing && toast.visible && toast.aboveBar && toast.hitInside && toast.hitNotBar && String(toast.hitText).includes('已保存到本地草稿');
    check(`[${vp.width}x${vp.height}/${appearanceKey}] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本`, toastOk, JSON.stringify(toast));
    await screenshot(`toast-${appearanceKey}-${vp.width}x${vp.height}.png`);
    await sendKey('Escape', 'Escape', 27);
    await sleep(400);
    return toastOk;
  };
  const popoverChecks = async (appearanceKey, appearanceLabel) => {
    await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await resetScrollTop();
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 6, y: 6 });
    await sleep(80);
    const tipInfo = await labelInfo('悬停看 Tooltip');
    await sleep(260);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tipInfo.x - 2, y: tipInfo.y });
    await sleep(60);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tipInfo.x, y: tipInfo.y });
    await sleep(500);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tipInfo.x + 1, y: tipInfo.y });
    await sleep(900);
    const tipVisible = await bodyHas('保存到本地草稿（⌘S）');
    check(`[${appearanceKey}] Tooltip 悬停出现文案`, tipVisible);
    await screenshot(`tooltip-${appearanceKey}-1280x900.png`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 6, y: 6 });
    await sleep(300);
    const adaInfo = await labelInfo('@ada');
    await sleep(260);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: adaInfo.x - 2, y: adaInfo.y });
    await sleep(40);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: adaInfo.x, y: adaInfo.y });
    await sleep(420);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: adaInfo.x + 1, y: adaInfo.y });
    await sleep(600);
    const adaVisible = (await bodyHas('Ada Lovelace')) && (await bodyHas('计算科学先驱'));
    check(`[${appearanceKey}] HoverCard 悬停出现 Ada Lovelace 面板`, adaVisible);
    await screenshot(`hovercard-${appearanceKey}-1280x900.png`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 6, y: 6 });
    await sleep(400);
    return tipVisible && adaVisible;
  };
  const modalChecks = async (appearanceKey, appearanceLabel) => {
    await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await resetScrollTop();
    const before = await canvasCount();
    await pressLabel('打开 Sheet');
    await sleep(550);
    const sheetOpen = await hasLabel('筛选条件');
    const sheetShader = (await canvasCount()) > before;
    check(`[${appearanceKey}] Sheet 使用玻璃 popup 材质（shader canvas）`, sheetOpen && sheetShader, `open=${sheetOpen} canvas ${before} -> ${await canvasCount()}`);
    await screenshot(`sheet-${appearanceKey}-1280x900.png`);
    await sendKey('Escape', 'Escape', 27);
    await sleep(500);
    const sheetClosed = !(await hasLabel('筛选条件'));
    check(`[${appearanceKey}] Sheet Esc 关闭`, sheetClosed);
    await resetScrollTop();
    const beforeAlert = await canvasCount();
    await pressLabel('打开 AlertDialog');
    await sleep(550);
    const alertOpen = (await hasLabel('删除这个项目？')) && (await evaluate(`!!document.querySelector('[role="alertdialog"]')`));
    const alertShader = (await canvasCount()) > beforeAlert;
    check(`[${appearanceKey}] AlertDialog 使用玻璃 popup 材质（shader canvas）`, alertOpen && alertShader, `open=${alertOpen} canvas ${beforeAlert} -> ${await canvasCount()}`);
    await screenshot(`alert-${appearanceKey}-1280x900.png`);
    await sendKey('Escape', 'Escape', 27);
    await sleep(500);
    const alertClosed = !(await hasLabel('删除这个项目？'));
    check(`[${appearanceKey}] AlertDialog Esc 关闭`, alertClosed);
    return sheetOpen && sheetShader && sheetClosed && alertOpen && alertShader && alertClosed;
  };
  const focusChecks = async (appearanceKey, appearanceLabel) => {
    await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
    await resetScrollTop();
    await evaluate(`(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return true; })()`);
    let found = null;
    for (let i = 0; i < 10; i++) {
      await sendKey('Tab', 'Tab', 9);
      await sleep(140);
      const info = await evaluate(`(() => {
        const a = document.activeElement;
        if (!a || a === document.body || a === document.documentElement) return null;
        const s = getComputedStyle(a);
        const ow = parseFloat(s.outlineWidth || '0');
        return {
          tag: a.tagName,
          label: a.getAttribute('aria-label') || (a.textContent || '').trim().slice(0, 24),
          outlineStyle: s.outlineStyle,
          outlineWidth: ow,
          outlineColor: s.outlineColor,
        };
      })()`);
      if (info && info.outlineStyle === 'solid' && info.outlineWidth >= 2) { found = info; break; }
    }
    check(`[${appearanceKey}] Tab 键盘焦点环可见（glassFocusRing）`, !!found, JSON.stringify(found));
    await screenshot(`focus-ring-${appearanceKey}-1280x900.png`);
    return !!found;
  };

  const backdropBarChecks = async () => {
    const results = [];
    for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      currentViewport = vp;
      await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
      await sleep(220);
      await send('Page.navigate', { url: opt.url });
      const ready = await waitReady();
      if (!ready) throw new Error('backdrop-bar: page not ready');
      for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
        await resetScrollTop();
        await ensureBarOpen();
        await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
        await pressLabel('表面：混合', { scroll: false });
        await sleep(260);
        await pressLabel('收起底图栏', { scroll: false });
        await sleep(380);
        const collapsed = await evaluate(`(() => {
          const bar = document.querySelector('[data-testid="backdrop-bar"]');
          const expand = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === '展开底图栏');
          const thumbs = [...document.querySelectorAll('[aria-label]')].filter((e) => (e.getAttribute('aria-label') || '').startsWith('切换底图：')).length;
          const r = bar ? bar.getBoundingClientRect() : null;
          return { hasExpand: !!expand, expandedAttr: expand ? expand.getAttribute('aria-expanded') : null, thumbs, bar: r ? { width: r.width, height: r.height, left: r.left, right: r.right } : null, text: bar ? bar.textContent : '' };
        })()`);
        const collapsedOk = collapsed.hasExpand && collapsed.expandedAttr === 'false' && collapsed.thumbs === 0 && collapsed.bar && collapsed.bar.width < 260 && collapsed.bar.height < 80 && collapsed.text.includes('底图 · 极光渐变');
        await pressLabel('展开底图栏', { scroll: false });
        await sleep(380);
        const expanded = await evaluate(`(() => {
          const collapse = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === '收起底图栏');
          const thumbs = [...document.querySelectorAll('[aria-label]')].filter((e) => (e.getAttribute('aria-label') || '').startsWith('切换底图：')).length;
          return { hasCollapse: !!collapse, expandedAttr: collapse ? collapse.getAttribute('aria-expanded') : null, thumbs };
        })()`);
        const expandedOk = expanded.hasCollapse && expanded.expandedAttr === 'true' && expanded.thumbs === 9;
        const entry = { viewport: `${vp.width}x${vp.height}`, appearance: appearanceKey, collapsedOk: !!collapsedOk, expandedOk, collapsed, expanded };
        results.push(entry);
        report.backdropBar.push(entry);
        check(`[底图栏 ${vp.width}x${vp.height}/${appearanceKey}] 点击收起为小胶囊、aria-expanded 同步、再点可展开`, !!collapsedOk && expandedOk, JSON.stringify(entry));
      }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    await send('Page.navigate', { url: opt.url });
    await waitReady();
    return results.every((r) => r.collapsedOk && r.expandedOk);
  };

  const focusScanChecks = async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(220);
    await send('Page.navigate', { url: opt.url });
    await waitReady();
    let allOk = true;
    for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
      await resetScrollTop();
      await ensureBarOpen();
      await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
      await pressLabel('表面：混合', { scroll: false });
      await resetScrollTop();
      await evaluate(`(() => { window.__focusIds = new WeakMap(); window.__focusNextId = 1; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return true; })()`);
      const stops = [];
      const seen = new Set();
      let passiveScrollStops = 0;
      for (let i = 0; i < 220; i++) {
        await sendKey('Tab', 'Tab', 9);
        await sleep(55);
        const info = await evaluate(`(() => {
          const a = document.activeElement;
          if (!a || a === document.body || a === document.documentElement) return null;
          if (!window.__focusIds.has(a)) window.__focusIds.set(a, window.__focusNextId++);
          const id = window.__focusIds.get(a);
          const s = getComputedStyle(a);
          const r = a.getBoundingClientRect();
          const cl = typeof a.className === 'string' ? a.className : '';
          const passiveScroll = a.tagName === 'DIV' && /\\bnsh-scroll\\b/.test(cl) && !a.getAttribute('role') && !a.getAttribute('aria-label') && !a.hasAttribute('tabindex');
          let ringOk = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth || '0') >= 2;
          let ringSource = ringOk ? 'self' : null;
          if (!ringOk) {
            let p = a.parentElement;
            for (let up = 0; up < 4 && p && p !== document.body; up++, p = p.parentElement) {
              const ps = getComputedStyle(p);
              if (ps.outlineStyle !== 'none' && parseFloat(ps.outlineWidth || '0') >= 2) { ringOk = true; ringSource = 'ancestor:' + (p.getAttribute('aria-label') || p.className); break; }
            }
          }
          return {
            id, tag: a.tagName, role: a.getAttribute('role'),
            label: a.getAttribute('aria-label') || (a.textContent || '').trim().slice(0, 40),
            outlineStyle: s.outlineStyle, outlineWidth: parseFloat(s.outlineWidth || '0'), outlineColor: s.outlineColor,
            boxShadow: s.boxShadow, ringOk, ringSource, passiveScroll,
            rect: { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) },
          };
        })()`);
        if (!info) break;
        if (info.passiveScroll) { passiveScrollStops++; continue; }
        if (seen.has(info.id)) { if (stops.length >= 24 && info.id === 1) break; continue; }
        seen.add(info.id);
        stops.push(info);
        if (stops.length >= 140) break;
      }
      report.focusStops[appearanceKey] = stops;
      const bad = stops.filter((x) => !x.ringOk);
      const hasRequired = (name) => stops.some((x) => x.label === name);
      const required = ['第 1 张', '下一张', '示例工程文件'];
      const missing = required.filter((n) => !hasRequired(n));
      const requiredRingOk = required.every((n) => stops.some((x) => x.label === n && x.ringOk));
      const ok = stops.length >= 20 && bad.length === 0 && missing.length === 0 && requiredRingOk;
      allOk = allOk && ok;
      check(`[全页 Tab 焦点扫描 ${appearanceKey}] 每个可交互焦点停靠都有 ≥2px 可见焦点环（含 Carousel 分页/翻页与 Tree）`, ok, `stops=${stops.length} ignoredPassiveScroll=${passiveScrollStops} bad=${bad.length} missing=${JSON.stringify(missing)} badSamples=${JSON.stringify(bad.slice(0, 4))}`);
    }
    return allOk;
  };

  const auditHitTargetsAt = async (vp, appearanceKey, appearanceLabel) => {
    currentViewport = vp;
    await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
    await sleep(220);
    await send('Page.navigate', { url: opt.url });
    const ready = await waitReady();
    if (!ready) throw new Error('hit-targets: page not ready at ' + vp.width + 'x' + vp.height);
    await resetScrollTop();
    await ensureBarOpen();
    const ensured = await ensureAppearance(appearanceKey, appearanceLabel);
    check(`[命中区 ${vp.width}x${vp.height}/${appearanceKey}] 进入目标外观`, ensured.ok, `status=${ensured.status} color=${ensured.footerColor} expected=${ensured.expected}`);
    await ensureBarOpen();
    const items = await evaluate(`(() => {
      const sel = 'input,button,a[href],[role="button"],[role="switch"],[role="checkbox"],[role="radio"],[role="tab"],[role="link"],[role="tree"],[role="treeitem"],[role="combobox"],[role="slider"],[role="spinbutton"],[role="separator"],[tabindex="0"]';
      const els = [...new Set([...document.querySelectorAll(sel)])];
      const out = [];
      for (const el of els) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) continue;
        let op = 1, p = el, disabled = false;
        while (p && p !== document.documentElement) {
          const s = getComputedStyle(p);
          op *= parseFloat(s.opacity || '1');
          if (p.getAttribute && (p.getAttribute('aria-disabled') === 'true' || p.hasAttribute('disabled'))) disabled = true;
          p = p.parentElement;
        }
        if (disabled || op < 0.8) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 0.5 || r.height < 0.5) continue;
        const slopRaw = cs.getPropertyValue('--nsh-slop') || el.style.getPropertyValue('--nsh-slop') || '';
        const nums = (slopRaw.match(/-?[\\d.]+/g) || []).map((v) => Math.abs(parseFloat(v)));
        let t = 0, rr = 0, b = 0, l = 0;
        if (nums.length === 1) t = rr = b = l = nums[0];
        else if (nums.length === 2) { t = b = nums[0]; rr = l = nums[1]; }
        else if (nums.length === 3) { t = nums[0]; rr = l = nums[1]; b = nums[2]; }
        else if (nums.length >= 4) { t = nums[0]; rr = nums[1]; b = nums[2]; l = nums[3]; }
        let left = r.left - l, top = r.top - t, right = r.right + rr, bottom = r.bottom + b;
        const clippedBy = new Set();
        // 元素自身的 overflow hidden/clip 会裁掉 .nsh-slop::before 伸出元素矩形的部分
        const selfHx = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
        const selfHy = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
        if (selfHx) {
          if (left < r.left || right > r.right) clippedBy.add('self-x');
          left = Math.max(left, r.left); right = Math.min(right, r.right);
        }
        if (selfHy) {
          if (top < r.top || bottom > r.bottom) clippedBy.add('self-y');
          top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom);
        }
        // 祖先 overflow hidden/clip（如圆角玻璃容器）同样裁剪子元素命中区；
        // overflow auto/scroll 容器是滚动区，不在此处缩放（元素可滚入视野）。
        for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
          // 滚动容器与根容器只表示当前视口，不代表元素固有命中区，跳过（元素可滚入视野）
          if (p.classList && (p.classList.contains('nsh-scroll') || p.classList.contains('nsh-root'))) break;
          const ps = getComputedStyle(p);
          const hx = ps.overflowX === 'hidden' || ps.overflowX === 'clip';
          const hy = ps.overflowY === 'hidden' || ps.overflowY === 'clip';
          if (!hx && !hy) continue;
          const pr = p.getBoundingClientRect();
          if (hx) {
            const nl = Math.max(left, pr.left), nr = Math.min(right, pr.right);
            if (nl !== left || nr !== right) clippedBy.add('ancestor-x');
            left = nl; right = nr;
          }
          if (hy) {
            const nt = Math.max(top, pr.top), nb = Math.min(bottom, pr.bottom);
            if (nt !== top || nb !== bottom) clippedBy.add('ancestor-y');
            top = nt; bottom = nb;
          }
        }
        const effW = Math.max(0, right - left);
        const effH = Math.max(0, bottom - top);
        out.push({
          label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 30) || el.tagName,
          tag: el.tagName, role: el.getAttribute('role'),
          rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10],
          slop: slopRaw.trim(),
          rawEffective: [Math.round((r.width + l + rr) * 10) / 10, Math.round((r.height + t + b) * 10) / 10],
          effective: [Math.round(effW * 10) / 10, Math.round(effH * 10) / 10],
          clippedBy: [...clippedBy],
          ok: effW >= 44 && effH >= 44,
        });
      }
      return out;
    })()`);
    const failures = items.filter((x) => !x.ok);
    const upstreamExceptions = failures.filter((x) => x.label === '调整侧栏宽度');
    const remaining = failures.filter((x) => x.label !== '调整侧栏宽度');
    const record = {
      viewport: `${vp.width}x${vp.height}`, appearance: appearanceKey,
      total: items.length, passed: items.length - failures.length, failed: failures.length,
      upstreamExceptions, remaining, failures,
    };
    check(`[命中区 ${vp.width}x${vp.height}/${appearanceKey}] 按 overflow 裁剪后真实有效命中区：除已声明 nsh/base 上游例外外 ≥44×44`, ensured.ok && remaining.length === 0, `total=${items.length} passed=${items.length - failures.length} upstreamExceptions=${upstreamExceptions.length} remaining=${remaining.length} failures=${JSON.stringify(remaining.slice(0, 12))}`);
    return { ok: ensured.ok && remaining.length === 0, record };
  };

  const hitTargetChecks = async () => {
    const results = [];
    let allOk = true;
    for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
        const res = await auditHitTargetsAt(vp, appearanceKey, appearanceLabel);
        results.push(res.record);
        allOk = allOk && res.ok;
      }
    }
    report.hitTargets = results;
    report.hitTargetsSummary = {
      totalCombos: results.length,
      allOk,
      totalsByCombo: results.map((r) => ({ viewport: r.viewport, appearance: r.appearance, total: r.total, passed: r.passed, upstreamExceptions: r.upstreamExceptions.length, remaining: r.remaining.length })),
    };
    return allOk;
  };

  const hitClickChecks = async () => {
    const results = [];
    let allOk = true;
    for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
        currentViewport = vp;
        await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
        await sleep(220);
        await send('Page.navigate', { url: opt.url });
        const ready = await waitReady();
        if (!ready) throw new Error('hit-clicks: page not ready at ' + vp.width + 'x' + vp.height);
        await resetScrollTop();
        await ensureBarOpen();
        const ensured = await ensureAppearance(appearanceKey, appearanceLabel);
        await ensureBarOpen();
        const tag = `${vp.width}x${vp.height}/${appearanceKey}`;
        const steps = [];
        const record = (name, pass, detail) => {
          steps.push({ name, pass, detail });
          check(`[命中区真实点击 ${tag}] ${name}`, pass, detail);
          allOk = allOk && pass;
        };
        const thumbInfo = (label) => evaluate(`(() => {
          const el = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify('切换底图：' + label)});
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const vis = el.firstElementChild ? el.firstElementChild.getBoundingClientRect() : r;
          return {
            rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
            visual: { left: vis.left, top: vis.top, right: vis.right, bottom: vis.bottom, width: vis.width, height: vis.height },
            selected: el.getAttribute('aria-selected') === 'true',
          };
        })()`);
        const selectedLabel = () => evaluate(`(() => {
          const el = [...document.querySelectorAll('[aria-label]')].find((e) => (e.getAttribute('aria-label') || '').startsWith('切换底图：') && e.getAttribute('aria-selected') === 'true');
          return el ? el.getAttribute('aria-label').replace('切换底图：', '') : null;
        })()`);
        const findUnselected = async (exclude) => {
          for (const label of ['霞光雪山', '阳光森林', '星夜雪峰', '迷雾群山', '海岸航拍', '极光渐变']) {
            if (label === exclude) continue;
            const info = await thumbInfo(label);
            if (info && !info.selected) return { label, info };
          }
          return null;
        };
        // 上外扩区：点击视觉缩略图上方 4px（在外层 44×44 按钮内）
        const t1 = await findUnselected(null);
        if (!t1) {
          record('顶部外扩区点击切换底图', false, 'no unselected thumbnail');
        } else {
          const x = t1.info.visual.left + t1.info.visual.width / 2;
          const y = t1.info.visual.top - 4;
          const insideOuter = y >= t1.info.rect.top && y <= t1.info.rect.bottom;
          await clickAt(x, y);
          const after = await selectedLabel();
          record('顶部外扩区点击切换底图', insideOuter && after === t1.label, `target=${t1.label} point=${x.toFixed(1)},${y.toFixed(1)} visualTop=${t1.info.visual.top.toFixed(1)} outerTop=${t1.info.rect.top.toFixed(1)} outerH=${t1.info.rect.height.toFixed(1)} -> ${after}`);
        }
        // 下外扩区：点击视觉缩略图下方 4px（在外层 44×44 按钮内）
        const t2 = await findUnselected(t1 ? t1.label : null);
        if (!t2) {
          record('底部外扩区点击切换底图', false, 'no unselected thumbnail');
        } else {
          const x = t2.info.visual.left + t2.info.visual.width / 2;
          const y = t2.info.visual.bottom + 4;
          const insideOuter = y >= t2.info.rect.top && y <= t2.info.rect.bottom;
          await clickAt(x, y);
          const after = await selectedLabel();
          record('底部外扩区点击切换底图', insideOuter && after === t2.label, `target=${t2.label} point=${x.toFixed(1)},${y.toFixed(1)} visualBottom=${t2.info.visual.bottom.toFixed(1)} outerBottom=${t2.info.rect.bottom.toFixed(1)} outerH=${t2.info.rect.height.toFixed(1)} -> ${after}`);
        }
        const rectOf = (label) => evaluate(`(() => {
          const el = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify(label)});
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        })()`);
        const thumbCount = () => evaluate(`[...document.querySelectorAll('[aria-label]')].filter((e) => (e.getAttribute('aria-label') || '').startsWith('切换底图：')).length`);
        // 收起：顶边 / 底边各一次真实点击；展开：底边 / 顶边各一次
        for (const [cycle, cEdge, eEdge] of [[1, 'top', 'bottom'], [2, 'bottom', 'top']]) {
          await ensureBarOpen();
          const cr = await rectOf('收起底图栏');
          if (!cr) {
            record(`第 ${cycle} 轮收起按钮 ${cEdge} 边缘点击`, false, 'collapse button missing');
            break;
          }
          const cx = cr.left + cr.width / 2;
          const cy = cEdge === 'top' ? cr.top + 4 : cr.bottom - 4;
          await clickAt(cx, cy);
          const collapsedOk = (await hasLabel('展开底图栏')) && (await thumbCount()) === 0;
          record(`收起按钮 ${cEdge} 边缘点击`, collapsedOk, `point=${cx.toFixed(1)},${cy.toFixed(1)} rect=${cr.width.toFixed(1)}x${cr.height.toFixed(1)} collapsed=${collapsedOk}`);
          const er = await rectOf('展开底图栏');
          if (!er) {
            record(`第 ${cycle} 轮展开按钮 ${eEdge} 边缘点击`, false, 'expand button missing');
            break;
          }
          const ex = er.left + er.width / 2;
          const ey = eEdge === 'bottom' ? er.bottom - 4 : er.top + 4;
          await clickAt(ex, ey);
          const expandedOk = (await hasLabel('收起底图栏')) && (await thumbCount()) === 9;
          record(`展开按钮 ${eEdge} 边缘点击`, expandedOk, `point=${ex.toFixed(1)},${ey.toFixed(1)} rect=${er.width.toFixed(1)}x${er.height.toFixed(1)} expanded=${expandedOk}`);
        }
        results.push({ viewport: `${vp.width}x${vp.height}`, appearance: appearanceKey, ensured, steps });
      }
    }
    report.hitClicks = results;
    // 复位到桌面加载态，供后续阶段使用
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: opt.url });
    await waitReady();
    return allOk;
  };

  const gbuttonThemeChecks = async () => {
    currentViewport = { width: 1280, height: 900 };
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    const labels = ['主按钮', '次按钮', '幽灵', '危险', '打开 AlertDialog', '显示 Toast', '推进进度'];
    const sample = async (mode) => {
      await resetScrollTop();
      await pressLabel(mode === 'light' ? '外观：浅色' : '外观：深色', { scroll: false });
      await sleep(350);
      const out = {};
      for (const label of labels) {
        const r = await measureLabelContrast(label);
        out[label] = r;
      }
      return out;
    };
    const light = await sample('light');
    const dark = await sample('dark');
    const light2 = await sample('light');
    const rows = [];
    for (const label of labels) {
      const l = light[label], d = dark[label], l2 = light2[label];
      rows.push({ label, light: l, dark: d, light2: l2 });
    }
    report.gbuttonTheme = rows;
    for (const row of rows) {
      const changed = row.light.color !== row.dark.color;
      const restored = row.light2.color === row.light.color;
      const ok = changed && restored && row.light.minRatio >= 4.5 && row.dark.minRatio >= 4.5 && row.light2.minRatio >= 4.5;
      check(`[GButton 主题切换] ${row.label} 浅→深→浅颜色响应且实际合成对比 ≥4.5`, ok, `light=${row.light.color} ${row.light.minRatio} dark=${row.dark.color} ${row.dark.minRatio} light2=${row.light2.color} ${row.light2.minRatio}`);
    }
    const allOk = rows.every((r) => r.light.color !== r.dark.color && r.light2.color === r.light.color && r.light.minRatio >= 4.5 && r.dark.minRatio >= 4.5);
    report.interactions.gbuttonTheme = allOk;
    await resetScrollTop();
    await pressLabel('外观：浅色', { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await ensureBarOpen();
    await resetScrollTop();
    return allOk;
  };

  const footerContrastChecks = async (vp) => {
    currentViewport = vp;
    await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
    await sleep(250);
    await send('Page.navigate', { url: opt.url });
    const ready = await waitReady();
    if (!ready) throw new Error('footer-contrast: page not ready at ' + vp.width + 'x' + vp.height);
    await ensureBarOpen();
    const combos = [];
    for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
      const ensured = await ensureAppearance(appearanceKey, appearanceLabel);
      check(`[footer ${vp.width}x${vp.height}/${appearanceKey}] 进入目标外观（页脚字色=${ensured.footerColor}，期望 ${ensured.expected}）`, ensured.ok, `status=${ensured.status} color=${ensured.footerColor} expected=${ensured.expected} attempts=${ensured.attempts}`);
      for (const [surfaceKey, surfaceLabel] of [['hybrid', '混合'], ['liquid', '通透'], ['frosted', '磨砂']]) {
        await resetScrollTop();
        const appNow = await ensureAppearance(appearanceKey, appearanceLabel);
        if (!appNow.ok) {
          check(`[footer ${appearanceKey}/${surfaceKey}/${vp.width}x${vp.height}] 页脚对比循环前外观为目标值`, false, JSON.stringify(appNow));
        }
        await pressLabel(`表面：${surfaceLabel}`, { scroll: false });
        await sleep(250);
        for (const [bgKey, bgLabel] of [['aurora', '极光渐变'], ['forest', '阳光森林'], ['snowpeak', '星夜雪峰']]) {
          await ensureBarOpen();
          await pressLabel(`切换底图：${bgLabel}`, { scroll: false });
          await sleep(300);
          await evaluate(`(() => { const sc = document.querySelector('.nsh-scroll'); if (sc) sc.scrollTop = sc.scrollHeight; return true; })()`);
          await sleep(450);
          const meta = await evaluate(`(() => {
            const el = document.querySelector('[data-testid="page-footer"]');
            const bar = document.querySelector('[data-testid="backdrop-bar"]');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            const br = bar ? bar.getBoundingClientRect() : null;
            const cs = getComputedStyle(el);
            window.__footerPrev = el.style.visibility;
            el.style.visibility = 'hidden';
            return { color: cs.color, rect: { x: r.left, y: r.top, w: r.width, h: r.height }, visible: r.top >= 0 && r.bottom <= innerHeight, aboveBar: !br || r.bottom <= br.top + 1, bar: br ? { top: br.top } : null };
          })()`);
          if (!meta) {
            await evaluate(`(() => { const el = document.querySelector('[data-testid="page-footer"]'); if (el) el.style.visibility = ''; return true; })()`);
            check(`[footer ${appearanceKey}/${surfaceKey}/${bgKey}/${vp.width}x${vp.height}] 页脚实际渲染对比 ≥4.5`, false, 'missing footer');
            continue;
          }
          const x = Math.max(0, Math.floor(meta.rect.x));
          const y = Math.max(0, Math.floor(meta.rect.y));
          const right = Math.min(vp.width, Math.ceil(meta.rect.x + meta.rect.w));
          const bottom = Math.min(vp.height, Math.ceil(meta.rect.y + meta.rect.h));
          const { buf, img } = await captureClipImage({ x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) });
          fs.writeFileSync(path.join(outDir, `footer-${appearanceKey}-${surfaceKey}-${bgKey}-${vp.width}x${vp.height}.png`), buf);
          await evaluate(`(() => { const el = document.querySelector('[data-testid="page-footer"]'); if (el) el.style.visibility = window.__footerPrev || ''; return true; })()`);
          const fg = parseCssColor(meta.color);
          const res = minContrastInRect(img, [0, 0, img.width, img.height], fg);
          const ratio = Number(res.ratio.toFixed(2));
          const expectedColor = EXPECTED_FOOTER_COLOR[appearanceKey];
          const colorOk = sameColor(meta.color, expectedColor);
          const entry = { viewport: `${vp.width}x${vp.height}`, appearance: appearanceKey, surface: surfaceKey, background: bgKey, color: meta.color, expectedColor, colorOk, minRatio: ratio, worstBg: res.bg, visible: meta.visible, aboveBar: meta.aboveBar };
          report.footerContrast.push(entry);
          combos.push(entry);
          check(`[footer ${appearanceKey}/${surfaceKey}/${bgKey}/${vp.width}x${vp.height}] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观`, ratio >= 4.5 && meta.visible && meta.aboveBar && colorOk, `min=${ratio} color=${meta.color} expected=${expectedColor} colorOk=${colorOk} bg=${JSON.stringify(res.bg)} visible=${meta.visible} aboveBar=${meta.aboveBar}`);
        }
      }
    }
    const expectedCount = 18;
    const colorMismatches = combos.filter((c) => !c.colorOk);
    check(`[footer ${vp.width}x${vp.height}] 18 条页脚记录外观与字色逐一对应`, combos.length === expectedCount && colorMismatches.length === 0, `count=${combos.length} expected=${expectedCount} mismatches=${JSON.stringify(colorMismatches.map((c) => ({ appearance: c.appearance, surface: c.surface, background: c.background, color: c.color, expectedColor: c.expectedColor })))}`);
    await resetScrollTop();
    await pressLabel('外观：浅色', { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await ensureBarOpen();
    await pressLabel('切换底图：极光渐变', { scroll: false });
    await resetScrollTop();
    return combos.every((c) => c.minRatio >= 4.5 && c.visible && c.aboveBar && c.colorOk);
  };

  const renderedContrastChecks = async () => {
    const comboFilter = process.env.VERIFY_CDP_COMBO ? process.env.VERIFY_CDP_COMBO.split(',') : null;
    let combos = [];
    for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
      for (const [surfaceKey, surfaceLabel] of [['hybrid', '混合'], ['liquid', '通透'], ['frosted', '磨砂']]) {
        for (const [bgKey, bgLabel] of [['aurora', '极光渐变'], ['forest', '阳光森林'], ['snowpeak', '星夜雪峰']]) {
          combos.push({ viewport: { width: 1280, height: 900 }, appearanceKey, appearanceLabel, surfaceKey, surfaceLabel, bgKey, bgLabel });
        }
      }
    }
    for (const combo of [
      { viewport: { width: 390, height: 844 }, appearanceKey: 'light', appearanceLabel: '浅色', surfaceKey: 'liquid', surfaceLabel: '通透', bgKey: 'aurora', bgLabel: '极光渐变' },
      { viewport: { width: 390, height: 844 }, appearanceKey: 'dark', appearanceLabel: '深色', surfaceKey: 'hybrid', surfaceLabel: '混合', bgKey: 'forest', bgLabel: '阳光森林' },
    ]) combos.push(combo);
    if (comboFilter) combos = combos.filter((c) => comboFilter.includes(`${c.appearanceKey}/${c.surfaceKey}/${c.bgKey}/${c.viewport.width}`) || comboFilter.includes(`${c.appearanceKey}/${c.surfaceKey}/${c.bgKey}`));

    const collectAllText = () => evaluate(`(() => {
      const vw = innerWidth, vh = innerHeight;
      const bar = document.querySelector('[data-testid="backdrop-bar"]');
      const br = bar ? bar.getBoundingClientRect() : null;
      const out = [];
      for (const el of document.querySelectorAll('span.nsh-run')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim())) continue;
        const txt = (el.textContent || '').trim();
        if (!txt) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity || '1') === 0) continue;
        let op = 1, p = el, disabled = false;
        while (p && p !== document.documentElement) {
          const s = getComputedStyle(p);
          op *= parseFloat(s.opacity || '1');
          if (p.getAttribute && (p.getAttribute('aria-disabled') === 'true' || p.hasAttribute('disabled'))) disabled = true;
          p = p.parentElement;
        }
        if (disabled || op < 0.8) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        // 裁掉被 overflow hidden/scroll 祖先（如横向 Carousel 轨道）裁出可见区的文字
        let clipL = 0, clipT = 0, clipR = vw, clipB = vh;
        for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
          const ps = getComputedStyle(p);
          const ox = ps.overflowX, oy = ps.overflowY;
          const hx = ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip';
          const hy = oy === 'hidden' || oy === 'auto' || oy === 'scroll' || oy === 'clip';
          if (!hx && !hy) continue;
          const pr = p.getBoundingClientRect();
          if (hx) { clipL = Math.max(clipL, pr.left); clipR = Math.min(clipR, pr.right); }
          if (hy) { clipT = Math.max(clipT, pr.top); clipB = Math.min(clipB, pr.bottom); }
        }
        const left = Math.max(0, Math.floor(Math.max(r.left, clipL)));
        const top = Math.max(0, Math.floor(Math.max(r.top, clipT)));
        const right = Math.min(vw, Math.ceil(Math.min(r.right, clipR)));
        const bottom = Math.min(vh, Math.ceil(Math.min(r.bottom, clipB)));
        if (right - left < 1 || bottom - top < 1) continue;
        if (br && right > br.left - 2 && left < br.right + 2 && bottom > br.top - 2 && top < br.bottom + 2) continue;
        out.push({ text: txt.slice(0, 48), color: cs.color, fontSize: cs.fontSize, fontWeight: cs.fontWeight, rect: [left, top, right - left, bottom - top] });
      }
      return out;
    })()`);

    let activeVpKey = '';
    for (const combo of combos) {
      const vp = combo.viewport;
      const label = `[render-contrast ${combo.appearanceKey}/${combo.surfaceKey}/${combo.bgKey}/${vp.width}x${vp.height}]`;
      currentViewport = vp;
      const vpKey = `${vp.width}x${vp.height}`;
      if (vpKey !== activeVpKey) {
        activeVpKey = vpKey;
        await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
        await sleep(250);
        await send('Page.navigate', { url: opt.url });
        const ready = await waitReady();
        if (!ready) throw new Error('render-contrast: page not ready at ' + vpKey);
      }
      await sleep(220);
      await resetScrollTop();
      await ensureBarOpen();
      const comboAppearance = await ensureAppearance(combo.appearanceKey, combo.appearanceLabel);
      if (!comboAppearance.ok) {
        check(`${label} 进入目标外观`, false, JSON.stringify(comboAppearance));
      }
      await pressLabel(`表面：${combo.surfaceLabel}`, { scroll: false });
      await ensureBarOpen();
      await pressLabel(`切换底图：${combo.bgLabel}`, { scroll: false });
      await sleep(300);
      // 将视口一次性拉高到整页内容高度：一次截帧覆盖所有文字，避免逐段滚动重复渲染
      const contentH = await evaluate(`(() => { const sc = document.querySelector('.nsh-scroll'); return Math.ceil(sc ? sc.scrollHeight : document.documentElement.scrollHeight); })()`);
      const tallH = Math.max(vp.height, contentH);
      await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: tallH, deviceScaleFactor: 1, mobile: false });
      await sleep(450);
      await evaluate(`(() => { const sc = document.querySelector('.nsh-scroll'); if (sc) sc.scrollTop = 0; window.scrollTo(0, 0); return true; })()`);
      await sleep(200);
      const items = await collectAllText();
      let failures = [], worst = null;
      if (items.length) {
        await evaluate(`(() => {
          const els = window.__renderAuditEls = [];
          for (const el of document.querySelectorAll('span.nsh-run')) {
            if (![...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim())) continue;
            els.push([el, el.style.visibility]);
            el.style.visibility = 'hidden';
          }
          return true;
        })()`);
        const img = await captureViewportImage();
        await evaluate(`(() => { for (const [e, v] of window.__renderAuditEls) e.style.visibility = v; return true; })()`);
        for (const item of items) {
          let fg;
          try { fg = parseCssColor(item.color); } catch { continue; }
          const res = minContrastInRect(img, item.rect, fg);
          const ratio = Number(res.ratio.toFixed(2));
          const rec = { text: item.text, color: item.color, fontSize: item.fontSize, fontWeight: item.fontWeight, ratio, worstBg: res.bg, rect: item.rect };
          if (!worst || ratio < worst.ratio) worst = rec;
          if (ratio < 4.5) failures.push(rec);
        }
      }
      const summary = {
        viewport: `${vp.width}x${vp.height}`, height: tallH,
        appearance: combo.appearanceKey, surface: combo.surfaceKey, background: combo.bgKey,
        worst, failureCount: failures.length, failures: failures.slice(0, 20),
      };
      report.renderContrast.push(summary);
      const detail = worst ? `min=${worst.ratio} text="${worst.text}" color=${worst.color} bg=${JSON.stringify(worst.worstBg)} failures=${failures.length}` : 'no visible text';
      check(`${label} 全部非禁用文字实际渲染对比 ≥4.5`, failures.length === 0 && !!worst && worst.ratio >= 4.5, detail);
      await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
      await sleep(200);
      await resetScrollTop();
    }
    await pressLabel('外观：浅色', { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await ensureBarOpen();
    await pressLabel('切换底图：极光渐变', { scroll: false });
    await resetScrollTop();
    return report.renderContrast.every((r) => r.failureCount === 0);
  };

  const onlyNew = process.env.VERIFY_CDP_ONLY_NEW === '1';
  if (!onlyNew) for (const vp of viewports) {
    currentViewport = vp;
    phase = `viewport-${vp.width}x${vp.height}`;
    await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: opt.url });
    const ready = await waitReady();
    check(`[${vp.width}x${vp.height}] 页面加载并出现液态玻璃 canvas`, ready);
    if (!ready) continue;
    if (!report.renderer) {
      report.renderer = await evaluate(`(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'none'; const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })()`);
    }

    // 溢出检查：亮/暗各一次
    for (const appearance of ['浅色', '深色']) {
      await pressLabel(`外观：${appearance}`, { scroll: false });
      await resetScrollTop();
      const ov = await evaluate(`(() => {
        const sc = document.querySelector('.nsh-scroll');
        const de = document.documentElement;
        return {
          innerWidth, docScrollWidth: de.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
          docScrollHeight: de.scrollHeight,
          scrollContainer: sc ? { scrollWidth: sc.scrollWidth, clientWidth: sc.clientWidth, scrollTop: sc.scrollTop } : null,
        };
      })()`);
      const bad = ov.docScrollWidth > ov.innerWidth || ov.bodyScrollWidth > ov.innerWidth || (ov.scrollContainer && ov.scrollContainer.scrollWidth > ov.scrollContainer.clientWidth + 1);
      report.overflow.push({ viewport: `${vp.width}x${vp.height}`, appearance, ...ov, horizontalOverflow: !!bad });
      check(`[${vp.width}x${vp.height}/${appearance}] 无横向溢出`, !bad, `docScrollWidth=${ov.docScrollWidth} innerWidth=${ov.innerWidth} scrollContainer=${ov.scrollContainer ? ov.scrollContainer.scrollWidth + '/' + ov.scrollContainer.clientWidth : 'n/a'}`);
    }

    // 亮/暗 × 三表面截图（每次切换后回到顶部）
    for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
      for (const [surfaceKey, surfaceLabel] of [['hybrid', '混合'], ['liquid', '通透'], ['frosted', '磨砂']]) {
        await pressLabel(`外观：${appearanceLabel}`, { scroll: false });
        await pressLabel(`表面：${surfaceLabel}`, { scroll: false });
        await resetScrollTop();
        const stateOk = (await hasLabel(`外观状态 · ${appearanceLabel} / 选择 ${appearanceLabel}`)) && (await hasLabel(`表面 · ${surfaceLabel}`));
        const status = await getLabels('外观状态');
        check(`[${vp.width}x${vp.height}/${appearanceKey}/${surfaceKey}] 状态切换`, stateOk, `status=${JSON.stringify(status)}`);
        await sleep(500);
        await screenshot(`${appearanceKey}-${surfaceKey}-${vp.width}x${vp.height}.png`);
      }
    }

    // 同状态重复截图（确定性）
    await pressLabel('外观：浅色', { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await resetScrollTop();
    await sleep(600);
    await screenshot(`determinism-${vp.width}x${vp.height}-a.png`);
    await sleep(400);
    await screenshot(`determinism-${vp.width}x${vp.height}-b.png`);

    // Toast 与页脚不被底栏遮挡（桌面/移动 × 亮/暗）
    for (const [appearanceKey, appearanceLabel] of [['light', '浅色'], ['dark', '深色']]) {
      await overlayChecks(appearanceKey, appearanceLabel, vp);
    }
    await pressLabel('外观：浅色', { scroll: false });
    await pressLabel('表面：混合', { scroll: false });
    await resetScrollTop();

    // 交互（桌面视口做完整交互与过程帧；移动视口至少验证一次点击）
    if (vp.width >= 1000) {
      await pressLabel('分段：月');
      const tabOk = await hasLabelPrefix('GlassTabs · 选中片是滑行的通透镜片（当前分段：月）');
      report.interactions.glassTabs = tabOk;
      check('GlassTabs 点击「月」', tabOk, JSON.stringify(await getLabels('GlassTabs')));

      // GlassSwitch：旋钮/中心/标签/左右两侧轨道全部真实点击切换
      await labelInfo('夜间模式 · 开');
      const swRect = await switchRect('夜间模式');
      check('GlassSwitch role=switch 命中区 >= 44pt', !!swRect && swRect.height >= 44 && swRect.width >= 44, JSON.stringify(swRect));
      if ((await switchState('夜间模式')) !== 'on') {
        const fix = await switchRect('夜间模式');
        await clickAt(fix.left + 28, fix.top + fix.height / 2);
      }
      let switchSequenceOk = true;
      const positions = [
        ['旋钮（开位置）', 40],
        ['旋钮（关位置）', 16],
        ['开关中心', 28],
        ['文字标签', 86],
        ['左侧轨道', 6],
        ['右侧轨道', 50],
      ];
      for (const [name, dx] of positions) {
        const r = await switchRect('夜间模式');
        const before = await switchState('夜间模式');
        await clickAt(r.left + dx, r.top + r.height / 2);
        const after = await switchState('夜间模式');
        const ok = before !== '?' && after !== '?' && after !== before;
        check(`GlassSwitch ${name}点击切换「夜间模式」`, ok, `${before} -> ${after}`);
        switchSequenceOk = switchSequenceOk && ok;
      }
      const airR = await switchRect('隔空投送');
      const airBefore = await switchState('隔空投送');
      await clickAt(airR.left + (airBefore === 'on' ? 40 : 16), airR.top + airR.height / 2);
      const airAfter = await switchState('隔空投送');
      const airKnobOk = airBefore !== '?' && airAfter !== '?' && airAfter !== airBefore;
      check('GlassSwitch 点击旋钮切换「隔空投送」', airKnobOk, `${airBefore} -> ${airAfter}`);

      const swFocus = await evaluate(`(() => {
        const el = [...document.querySelectorAll('[role="switch"]')].find((e) => (e.getAttribute('aria-label') || '').startsWith('夜间模式'));
        if (!el) return false;
        el.focus();
        return document.activeElement === el;
      })()`);
      let kbOk = false;
      if (swFocus) {
        const s0 = await switchState('夜间模式');
        await sendKey(' ', 'Space', 32);
        await sleep(350);
        const s1 = await switchState('夜间模式');
        await sendKey('Enter', 'Enter', 13);
        await sleep(350);
        const s2 = await switchState('夜间模式');
        kbOk = s0 !== '?' && s1 !== '?' && s1 !== s0 && s2 !== '?' && s2 !== s1;
        check('GlassSwitch Space/Enter 键盘切换', kbOk, `${s0} -> ${s1} -> ${s2}`);
      } else {
        check('GlassSwitch Space/Enter 键盘切换', false, 'role=switch 无法获得键盘焦点');
      }
      report.interactions.glassSwitch = { sequence: switchSequenceOk, knob: airKnobOk, keyboard: kbOk };

      await pressLabel('复制文本');
      const group1 = await hasLabel('已操作 1 次');
      check('GlassButtonGroup 点击「复制文本」', group1, JSON.stringify(await getLabels('已操作')));
      report.interactions.glassButtonGroup = group1;

      await resetScrollTop();
      await pressLabel('切换底图：霞光雪山', { scroll: false });
      const bgOk = await hasLabel('底图 · 霞光雪山（页底切换）');
      check('底图切换「霞光雪山」', bgOk);
      report.interactions.backdrop = bgOk;
      await pressLabel('切换底图：极光渐变', { scroll: false });

      // Dialog 打开 + Esc 关闭
      await pressLabel('打开 Dialog');
      await sleep(350);
      const dialogOpen = await hasLabelPrefix('同步完成');
      check('Dialog 打开后出现「同步完成」', dialogOpen);
      await sendKey('Escape', 'Escape', 27);
      await sleep(500);
      const dialogClosed = !(await hasLabelPrefix('同步完成'));
      check('Dialog 按 Esc 关闭', dialogClosed);
      report.interactions.dialog = dialogOpen && dialogClosed;

      // Sheet / AlertDialog 玻璃材质与 Esc 关闭（亮/暗截图）
      await modalChecks('light', '浅色');
      await modalChecks('dark', '深色');

      // Tooltip / HoverCard 悬停触发（亮/暗截图）
      await popoverChecks('light', '浅色');
      await popoverChecks('dark', '深色');

      // 键盘焦点环（亮/暗 Tab 遍历截图）
      await focusChecks('light', '浅色');
      await focusChecks('dark', '深色');

      // 按住/松开过程帧（真实 Input 事件 + 定时截图）
      await pressLabel('外观：浅色', { scroll: false });
      await pressLabel('表面：混合', { scroll: false });
      await resetScrollTop();
      await sleep(300);
      const btn = await hoverLabel('确认操作');
      // 等悬停鼓胀弹簧（hoverY 144/8.2）完全回稳再拍 hover 基准帧，
      // 否则 release-2 与 hover 的差异会来自 hover 自身尚未收敛，而不是回弹未稳。
      await sleep(2000);
      report.pressFrames.push({ name: 'press-hover.png', stage: 'hover（已回稳）', rect: btn });
      await screenshot('press-hover.png');
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btn.x, y: btn.y, button: 'left', clickCount: 1 });
      await sleep(35);
      await screenshot('press-down-1.png');
      report.pressFrames.push({ name: 'press-down-1.png', stage: 'down ~35ms+', rect: btn });
      await sleep(220);
      await screenshot('press-down-2.png');
      report.pressFrames.push({ name: 'press-down-2.png', stage: 'down ~255ms+', rect: btn });
      // 松开帧用 CDP screencast 抓下一帧：captureScreenshot 在 SwiftShader 下要 300-500ms，
      // 会等弹簧几乎回弹完；screencast 在首个新帧就返回，得到真实的松开瞬态。
      await send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
      await sleep(140);
      screencastFrames.length = 0;
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btn.x, y: btn.y, button: 'left', clickCount: 1 });
      let releaseFrame = null;
      for (let i = 0; i < 40; i++) {
        await sleep(25);
        if (screencastFrames.length) { releaseFrame = screencastFrames[screencastFrames.length - 1]; break; }
      }
      await send('Page.stopScreencast').catch(() => {});
      if (releaseFrame) {
        fs.writeFileSync(path.join(outDir, 'press-release-1.png'), Buffer.from(releaseFrame.data, 'base64'));
      } else {
        await screenshot('press-release-1.png');
      }
      report.pressFrames.push({ name: 'press-release-1.png', stage: 'release first screencast frame（松开后首帧）', rect: btn });
      await sleep(500);
      await screenshot('press-release-2.png');
      report.pressFrames.push({ name: 'press-release-2.png', stage: 'release ~500ms+（回稳）', rect: btn });
      const hitOk = await hasLabelPrefix('同一份液态玻璃 WGSL：悬停像液滴一样鼓胀回弹、棱边最亮一段跟着指针走、按住向外生长。已触发 1 次');
      check('GlassButton 点击「确认操作」计数 +1', hitOk, JSON.stringify(await getLabels('同一份液态玻璃 WGSL')));
      report.interactions.glassButton = hitOk;
    } else {
      await pressLabel('分段：月');
      const tabOk = await hasLabelPrefix('GlassTabs · 选中片是滑行的通透镜片（当前分段：月）');
      check(`[${vp.width}x${vp.height}] 移动端点击 GlassTabs`, tabOk);
      report.interactions.mobileTab = tabOk;
    }
  }

  if (onlyNew) {
    currentViewport = { width: 1280, height: 900 };
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: opt.url });
    const ready = await waitReady();
    if (!ready) throw new Error('onlyNew: page not ready');
  }

  // P1-1 底图栏收起/展开（桌面/移动 × 亮/暗）
  phase = 'backdrop-bar';
  if (process.env.VERIFY_CDP_SKIP_BAR !== '1') await backdropBarChecks();

  // P1-3 全页 Tab 焦点扫描（亮/暗）
  phase = 'focus-scan';
  if (process.env.VERIFY_CDP_SKIP_FOCUS !== '1') await focusScanChecks();

  // P1-4 命中区审计（全部非禁用交互节点，含 hitSlop 与 overflow 裁剪后真实有效区）
  phase = 'hit-targets';
  if (process.env.VERIFY_CDP_SKIP_HIT !== '1') await hitTargetChecks();

  // P1-A 真实点击验证：缩略图上下外扩区、收起/展开按钮边缘（桌面/移动 × 亮/暗）
  phase = 'hit-clicks';
  if (process.env.VERIFY_CDP_SKIP_HIT !== '1') await hitClickChecks();

  // P0-1 GButton 运行期主题响应（浅→深→浅）
  phase = 'gbutton-theme';
  if (process.env.VERIFY_CDP_SKIP_GBUTTON !== '1') await gbuttonThemeChecks();

  // P0-2 页脚对比（亮/暗 × 三表面 × 三底图 × 桌面/移动）
  phase = 'footer-contrast';
  if (process.env.VERIFY_CDP_SKIP_FOOTER !== '1') {
    await footerContrastChecks({ width: 1280, height: 900 });
    await footerContrastChecks({ width: 390, height: 844 });
  }

  // P1-2 全页非禁用文字实际渲染对比（亮/暗 × 三表面 × 三底图 + 移动端抽检）
  phase = 'render-contrast';
  await renderedContrastChecks();

  // 无 shader 降级路径：屏蔽 WebGL，亮 -> 暗 -> 亮 切换后玻璃表面底色必须跟随主题
  phase = 'fallback';
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const fbUrl = opt.url + (opt.url.includes('?') ? '&' : '?') + 'nowebgl=1';
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(350);
  await send('Page.navigate', { url: fbUrl });
  let fbReady = false;
  for (let i = 0; i < 160; i++) {
    await sleep(100);
    try {
      const ok = await evaluate(`!!document.querySelector('[data-testid="hero-surface"]') && document.querySelectorAll('canvas.nsh-shader').length === 0`);
      if (ok) { fbReady = true; await sleep(500); break; }
    } catch {}
  }
  check('无 WebGL 降级路径加载（无 shader canvas）', fbReady);
  if (fbReady) {
    const readFallback = () => evaluate(`(() => {
      const s = document.querySelector('[data-testid="hero-surface"]');
      const b = document.querySelector('[data-testid="hero-primary-btn"]');
      return {
        surfaceBg: getComputedStyle(s).backgroundColor,
        buttonBg: getComputedStyle(b).backgroundColor,
        textColor: getComputedStyle(document.querySelector('[data-testid="hero-surface"]') || document.body).color,
      };
    })()`);
    await pressLabel('外观：浅色', { scroll: false });
    await sleep(450);
    const light = await readFallback();
    await screenshot('fallback-light-1280x900.png');
    await pressLabel('外观：深色', { scroll: false });
    await sleep(500);
    const dark = await readFallback();
    await screenshot('fallback-dark-1280x900.png');
    check('无 shader 降级：GlassSurface 背景随亮→暗变为暗色 token', light.surfaceBg !== dark.surfaceBg && /rgba?\(10,\s*16,\s*30/.test(dark.surfaceBg), `light=${light.surfaceBg} dark=${dark.surfaceBg}`);
    check('无 shader 降级：GlassButton 背景随亮→暗切换', light.buttonBg !== dark.buttonBg && /rgba?\(10,\s*16,\s*30/.test(dark.buttonBg), `light=${light.buttonBg} dark=${dark.buttonBg}`);
    await pressLabel('外观：浅色', { scroll: false });
    await sleep(450);
    const back = await readFallback();
    check('无 shader 降级：暗→亮恢复亮色 token', back.surfaceBg === light.surfaceBg && back.buttonBg === light.buttonBg, `back=${back.surfaceBg}/${back.buttonBg}`);
  }

  report.ok = report.errors.length === 0 && report.checks.every((c) => c.pass);
  await send('Page.close').catch(() => {});
}

try {
  await main();
} catch (e) {
  report.errors.push({ phase: 'fatal', kind: 'script', text: String(e?.stack ?? e) });
  report.ok = false;
  console.error('FATAL', e);
} finally {
  try { ws?.close(); } catch {}
  try { chrome.kill('SIGKILL'); } catch {}
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  fs.writeFileSync(path.join(outDir, 'cdp-report.json'), JSON.stringify(report, null, 2) + '\n');
  const lines = [
    '# CDP 真帧验证记录',
    '',
    `- 时间（UTC）：${report.timestamp}`,
    `- 命令：\`${report.command}\``,
    `- URL：${report.url}`,
    `- Chrome：${report.chrome}`,
    `- WebGL 渲染器：${report.renderer}`,
    `- 结论：${report.ok ? 'PASS' : 'FAIL'}（检查 ${report.checks.filter((c) => c.pass).length}/${report.checks.length} 通过，错误 ${report.errors.length}）`,
    '',
    `截图共 ${report.screenshots.length} 张，见本目录 PNG；按住过程帧：${report.pressFrames.map((f) => f.name + '(' + f.stage + ')').join('、')}`,
    '',
    '## 检查项',
    '',
    '| 检查 | 结果 | 详情 |',
    '|---|---|---|',
    ...report.checks.map((c) => `| ${c.name} | ${c.pass ? 'PASS' : 'FAIL'} | ${String(c.detail ?? '').replace(/\|/g, '\\|')} |`),
    '',
    '## 横向溢出',
    '',
    '| 视口 | 外观 | innerWidth | docScrollWidth | bodyScrollWidth | 滚动容器 scroll/client | 溢出 |',
    '|---|---|---|---|---|---|---|',
    ...report.overflow.map((o) => `| ${o.viewport} | ${o.appearance} | ${o.innerWidth} | ${o.docScrollWidth} | ${o.bodyScrollWidth} | ${o.scrollContainer ? o.scrollContainer.scrollWidth + '/' + o.scrollContainer.clientWidth : 'n/a'} | ${o.horizontalOverflow ? 'YES' : 'no'} |`),
    '',
    '## 页面错误 / 404',
    '',
    report.errors.length ? report.errors.map((e) => `- [${e.phase}] ${e.kind}: ${e.status ? e.status + ' ' : ''}${e.text ?? e.url ?? ''}`).join('\n') : '无',
    '',
    '## 限制',
    '',
    '- 无头 Chrome 的 WebGL 使用 SwiftShader 软件渲染，仅用于视觉/交互与真帧截图，不代表真机 GPU 帧率。',
    '- 截图为本机当前部署页状态；外部网络/字体差异可能造成细微像素差异。',
  ];
  fs.writeFileSync(path.join(outDir, 'cdp-report.md'), lines.join('\n') + '\n');
  console.log(`report -> ${path.relative(ROOT, outDir)}/cdp-report.{json,md} screenshots=${report.screenshots.length} errors=${report.errors.length}`);
  process.exit(report.ok ? 0 : 1);
}
