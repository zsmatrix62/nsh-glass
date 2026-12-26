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

    // 交互（桌面视口做完整交互与过程帧；移动视口至少验证一次点击）
    if (vp.width >= 1000) {
      await pressLabel('分段：月');
      const tabOk = await hasLabelPrefix('GlassTabs · 选中片是滑行的通透镜片（当前分段：月）');
      report.interactions.glassTabs = tabOk;
      check('GlassTabs 点击「月」', tabOk, JSON.stringify(await getLabels('GlassTabs')));

      // GlassSwitch：真实鼠标点击轨道中心（落在 26x26 旋钮/镜片层上）与轨道空余侧分别验证
      const clickAt = async (x, y, wait = 320) => {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await sleep(40);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await sleep(70);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        await sleep(wait);
      };
      const nightInfo = await hoverLabel('夜间模式 · 开');
      await clickAt(nightInfo.x, nightInfo.y);
      const nightCenterOk = await hasLabel('夜间模式 · 关');
      check('GlassSwitch 点击轨道中心（旋钮位置）切换「夜间模式」', nightCenterOk, nightCenterOk ? 'label 变为 关' : '无响应（仅轨道空余区可点）');
      await clickAt(nightInfo.left + 6, nightInfo.y);
      const nightEdgeOk = await hasLabel('夜间模式 · 关');
      check('GlassSwitch 点击轨道空余区切换「夜间模式」', nightEdgeOk, nightEdgeOk ? 'label 变为 关' : '未变化');

      const airInfo = await hoverLabel('隔空投送 · 关');
      await clickAt(airInfo.x, airInfo.y);
      const airCenterOk = await hasLabel('隔空投送 · 开');
      check('GlassSwitch 点击轨道中心（旋钮位置）切换「隔空投送」', airCenterOk, airCenterOk ? 'label 变为 开' : '无响应（仅轨道空余区可点）');
      await clickAt(airInfo.left + airInfo.width - 6, airInfo.y);
      const airEdgeOk = await hasLabel('隔空投送 · 开');
      check('GlassSwitch 点击轨道空余区切换「隔空投送」', airEdgeOk, airEdgeOk ? 'label 变为 开' : '未变化');
      report.interactions.glassSwitch = { centerClickOk: nightCenterOk && airCenterOk, emptyTrackClickOk: nightEdgeOk && airEdgeOk };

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
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await sleep(500);
      const dialogClosed = !(await hasLabelPrefix('同步完成'));
      check('Dialog 按 Esc 关闭', dialogClosed);
      report.interactions.dialog = dialogOpen && dialogClosed;

      // 按住/松开过程帧（真实 Input 事件 + 定时截图）
      await resetScrollTop();
      await sleep(300);
      const btn = await hoverLabel('确认操作');
      await sleep(700);
      report.pressFrames.push({ name: 'press-hover.png', stage: 'hover', rect: btn });
      await screenshot('press-hover.png');
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btn.x, y: btn.y, button: 'left', clickCount: 1 });
      await sleep(35);
      await screenshot('press-down-1.png');
      report.pressFrames.push({ name: 'press-down-1.png', stage: 'down ~35ms+', rect: btn });
      await sleep(220);
      await screenshot('press-down-2.png');
      report.pressFrames.push({ name: 'press-down-2.png', stage: 'down ~255ms+', rect: btn });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btn.x, y: btn.y, button: 'left', clickCount: 1 });
      await sleep(35);
      await screenshot('press-release-1.png');
      report.pressFrames.push({ name: 'press-release-1.png', stage: 'release ~35ms+', rect: btn });
      await sleep(350);
      await screenshot('press-release-2.png');
      report.pressFrames.push({ name: 'press-release-2.png', stage: 'release ~385ms+', rect: btn });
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
