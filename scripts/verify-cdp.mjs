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

  for (const vp of viewports) {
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
