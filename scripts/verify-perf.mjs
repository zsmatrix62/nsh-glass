#!/usr/bin/env node
/**
 * verify-perf.mjs — 记录 v0.1.0 可复现的性能观测数据（不作为真机帧率结论）。
 *
 * 采集：
 *  1. 打包体积：scripts/build-preview.sh 产物（.nsh/out/web）的原始/ gzip 体积与主要文件；
 *  2. nsh test preview --trace：首帧 eval/total、各交互步骤（含表面/底图/外观切换）的 ops / commit µs / mount items；
 *  3. CDP：JS/WASM 资源耗时与体积、页面可交互近似耗时、粗略 rAF 帧间隔分布、WebGL 渲染器；
 *  4. 机器与负载（loadavg / CPU / Chrome 版本）。
 *
 * 注意：无头 Chrome 使用 SwiftShader 软件渲染，且本脚本采集的是浏览器主线程 rAF / 资源计时，
 * 不能代表真机 GPU 帧率或手感；真机验收请用 `NSH_FPS=1 nsh run preview/App.tsx --fps`（见 docs/motion-and-performance.md）。
 *
 * 用法：node scripts/verify-perf.mjs [--url URL] [--app-dir DIR] [--skip-build] [--out-prefix PATH_PREFIX]
 * 退出码：0 采集成功；1 关键步骤失败（构建/trace/CDP）。
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = { url: 'https://proto.eeerr.cc/nsh-glass/', appDir: '.nsh/out/web', skipBuild: false, outPrefix: null };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url') opt.url = args[++i];
  else if (args[i] === '--app-dir') opt.appDir = args[++i];
  else if (args[i] === '--skip-build') opt.skipBuild = true;
  else if (args[i] === '--out-prefix') opt.outPrefix = args[++i];
  else if (args[i] === '-h' || args[i] === '--help') { console.log('usage: node scripts/verify-perf.mjs [--url URL] [--app-dir DIR] [--skip-build] [--out-prefix PATH]'); process.exit(0); }
  else { console.error('unknown arg', args[i]); process.exit(2); }
}
const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const prefix = opt.outPrefix ? path.resolve(ROOT, opt.outPrefix) : path.join(ROOT, 'docs', 'verification', `perf-${ts}`);
fs.mkdirSync(path.dirname(prefix), { recursive: true });
const env = { ...process.env, PATH: `${os.homedir()}/.local/bin:${process.env.PATH ?? ''}` };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {
  timestamp: new Date().toISOString(),
  command: 'node scripts/verify-perf.mjs' + args.filter((a, i) => !['--out-prefix'].includes(args[i - 1]) && a !== '--out-prefix').map((a) => ' ' + a).join(''),
  url: opt.url,
  machine: {
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpus: os.cpus().length,
    cpuModel: os.cpus()[0]?.model ?? 'unknown',
    loadavgStart: os.loadavg().map((x) => Number(x.toFixed(2))),
  },
  caveats: [
    '无头 Chrome 使用 SwiftShader 软件渲染（--disable-gpu），其帧间隔与 shader 耗时不代表真机 GPU。',
    '本机为共享开发机，loadavg 会影响计时；结果只用于同机复跑对比，不跨机器比较。',
    'nsh test --trace 记录的是引擎 commit/mount 操作数与 µs，不是屏幕帧率；真实手感需真机 `NSH_FPS=1 nsh run preview/App.tsx --fps` 或交互录屏。',
    'verify-cdp 截图与 verify-pixels 差异度用于回归；不能用软件渲染下的单帧时间推断 60fps。',
  ],
  bundle: null,
  trace: null,
  cdp: null,
  errors: [],
  ok: false,
};

function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: opts.timeout ?? 240000 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', error: r.error ? String(r.error) : null };
}

function measureBundle() {
  const appDir = path.resolve(ROOT, opt.appDir);
  if (!opt.skipBuild || !fs.existsSync(path.join(appDir, '..')) || !fs.readdirSync(appDir).length) {
    // 默认重新构建，保证记录与当前源码一致
    if (!opt.skipBuild) {
      const r = run('bash', ['scripts/build-preview.sh', '--out', opt.appDir]);
      if (r.status !== 0) throw new Error('build-preview.sh 失败: ' + (r.stderr || r.stdout).slice(-800));
    }
  }
  // 定位真正的 app 目录（含 index.html）
  let dir = appDir;
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    const subs = fs.readdirSync(appDir).map((n) => path.join(appDir, n)).filter((p) => fs.statSync(p).isDirectory() && fs.existsSync(path.join(p, 'index.html')));
    if (subs.length) dir = subs[0];
  }
  if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error('找不到打包产物 index.html：' + appDir);
  let total = 0, files = 0;
  const entries = [];
  const walk = (d) => {
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else {
        files++;
        total += st.size;
        const rel = path.relative(dir, p);
        let gzip = null, br = null;
        if (/\.(js|css|html|json|svg|txt)$/.test(name) && st.size < 4 * 1024 * 1024) {
          try { gzip = zlib.gzipSync(fs.readFileSync(p), { level: 9 }).length; } catch {}
        }
        if (fs.existsSync(p + '.gz')) br = fs.statSync(p + '.gz').size;
        if (fs.existsSync(p + '.br')) br = Math.min(br ?? Infinity, fs.statSync(p + '.br').size);
        entries.push({ file: rel, bytes: st.size, gzipBytes: gzip, compressedBytes: br });
      }
    }
  };
  walk(dir);
  entries.sort((a, b) => b.bytes - a.bytes);
  return {
    appDir: path.relative(ROOT, dir),
    files,
    totalBytes: total,
    gzipEstimateBytes: entries.reduce((s, e) => s + (e.gzipBytes ?? e.compressedBytes ?? e.bytes), 0),
    wasm: entries.filter((e) => e.file.endsWith('.wasm')).map((e) => ({ file: e.file, bytes: e.bytes, compressedBytes: e.compressedBytes })),
    topFiles: entries.slice(0, 10),
  };
}

function measureTrace() {
  const r = run('nsh', ['test', 'preview', '--trace'], { timeout: 240000 });
  if (r.status !== 0) throw new Error('nsh test preview --trace 失败: ' + (r.stderr || r.stdout).slice(-1000));
  const outLines = r.stdout.split(/\r?\n/);
  const errLines = r.stderr.split(/\r?\n/);
  // 步骤（── ...: N items）在 stdout，perf 计时在 stderr；两流顺序一一对应，按序配对
  const stepLines = [];
  for (const line of outLines) {
    const m = line.match(/^── (.+): (\d+) items/);
    if (m) stepLines.push({ step: m[1], items: Number(m[2]) });
  }
  const commits = [];
  let cur = null, pendingEventJs = null, firstFrame = null, initialCommit = null;
  for (const line of errLines) {
    let m;
    if ((m = line.match(/^perf first frame: eval (\d+)µs, total (\d+)µs/))) {
      firstFrame = { evalUs: Number(m[1]), totalUs: Number(m[2]) };
    } else if ((m = line.match(/^perf commit: (\d+) ops, (\d+)µs \(list js (\d+)µs\), (\d+) mount items, (\d+) nodes/))) {
      cur = { ops: Number(m[1]), us: Number(m[2]), listJsUs: Number(m[3]), mountItems: Number(m[4]), nodes: Number(m[5]), turnUs: null, eventJsUs: pendingEventJs };
      pendingEventJs = null;
      commits.push(cur);
      if (!initialCommit && cur.ops > 1000) initialCommit = { ...cur };
    } else if ((m = line.match(/^perf event js: (\d+)µs/))) {
      pendingEventJs = Number(m[1]);
    } else if ((m = line.match(/^perf turn: (\d+)µs/))) {
      if (cur && cur.turnUs === null) cur.turnUs = Number(m[1]);
    }
  }
  const steps = stepLines.map((s, i) => {
    const c = commits[i] ?? null;
    return { step: s.step, items: s.items, commit: c ? { ops: c.ops, us: c.us, listJsUs: c.listJsUs, mountItems: c.mountItems, nodes: c.nodes } : null, turnUs: c?.turnUs ?? null, eventJsUs: c?.eventJsUs ?? null };
  });
  const pick = (label) => steps.find((s) => s.step === label) ?? null;
  const summarySteps = {};
  for (const key of [
    'open(preview/App.tsx)',
    'press(确认操作)',
    'press(切换底图：霞光雪山)',
    'press(切换底图：极光渐变)',
    'press(分段：月)',
    'press(表面：磨砂)',
    'press(表面：通透)',
    'press(表面：混合)',
    'press(外观：浅色)',
    'press(外观：深色)',
    'press(打开 Dialog)',
  ]) summarySteps[key] = key === 'open(preview/App.tsx)' ? steps.find((s) => s.step === key && (s.commit?.ops ?? 0) > 1000) ?? pick(key) : pick(key);
  const summaryLine = (r.stderr.match(/✓ \d+ tests?: .*$/m) || [])[0] ?? null;
  return {
    testsSummary: summaryLine,
    bundleLine: (errLines.find((l) => l.startsWith('✓ Bundled preview/App.tsx')) ?? null),
    firstFrame,
    initialCommit,
    selectedSteps: summarySteps,
    stepCount: steps.length,
    commitCount: commits.length,
    selectedStepCount: Object.keys(summarySteps).length,
    allSteps: steps,
    rawTraceTail: [...outLines.slice(-4), ...errLines.slice(-4)],
  };
}

async function measureCdp() {
  const chromeBin = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : 'google-chrome';
  const port = 9800 + Math.floor(Math.random() * 100);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nsh-glass-perf-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, '--no-first-run', '--disable-extensions', '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let version = null;
    for (let i = 0; i < 80; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(100); } }
    if (!version) throw new Error('Chrome CDP 未就绪');
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    let seq = 0; const pending = new Map();
    ws.addEventListener('message', (ev) => { const msg = JSON.parse(ev.data); if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result); } });
    const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)); return r.result.value; };
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    const navStart = Date.now();
    await send('Page.navigate', { url: opt.url });
    let readyAt = null;
    for (let i = 0; i < 200; i++) { await sleep(50); if (await evaluate(`!!document.querySelector('[aria-label="确认操作"]') && document.querySelectorAll('canvas.nsh-shader').length > 0`)) { readyAt = Date.now() - navStart; break; } }
    if (readyAt === null) throw new Error('页面在 10s 内未就绪');
    await sleep(600);
    const nav = await evaluate(`(() => {
      const n = performance.getEntriesByType('navigation')[0];
      const res = performance.getEntriesByType('resource').map((r) => ({ name: r.name.replace(location.origin, ''), initiatorType: r.initiatorType, durationMs: +(r.duration.toFixed(1)), transferSize: r.transferSize, encodedBodySize: r.encodedBodySize, decodedBodySize: r.decodedBodySize }));
      return {
        timeOrigin: performance.timeOrigin,
        domContentLoadedMs: +(n.domContentLoadedEventEnd - n.startTime).toFixed(1),
        loadEventMs: +(n.loadEventEnd - n.startTime).toFixed(1),
        responseEndMs: +(n.responseEnd - n.startTime).toFixed(1),
        resources: res,
        wasmResources: res.filter((r) => r.name.endsWith('.wasm') || /nsh\..*\.js$/.test(r.name) || /app\..*\.js$/.test(r.name)),
        canvasCount: document.querySelectorAll('canvas.nsh-shader').length,
        innerWidth, innerHeight,
      };
    })()`);
    // 触发按压/悬停以采样动画期间的 rAF（点击「确认操作」并在按钮上小幅移动）
    const rect = await evaluate(`(() => { const el = document.querySelector('[aria-label="确认操作"]'); const sc = document.querySelector('.nsh-scroll'); if (sc) { const r = el.getBoundingClientRect(); sc.scrollTop += r.top - innerHeight / 2 + r.height / 2; } return true; })()`);
    await sleep(250);
    const pos = await evaluate(`(() => { const r = document.querySelector('[aria-label="确认操作"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const rafPromise = send('Runtime.evaluate', {
      awaitPromise: true, returnByValue: true,
      expression: `new Promise((resolve) => {
        const deltas = [];
        let last = null;
        const start = performance.now();
        function tick(t) {
          if (last !== null) deltas.push(+(t - last).toFixed(2));
          last = t;
          if (t - start < 1600) requestAnimationFrame(tick);
          else {
            const sorted = deltas.slice().sort((a, b) => a - b);
            const q = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null;
            resolve({ frames: deltas.length, durationMs: +(t - start).toFixed(0), meanMs: deltas.length ? +(deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(2) : null, medianMs: q(0.5), p90Ms: q(0.9), p99Ms: q(0.99), maxMs: Math.max(...deltas), deltas });
          }
        }
        requestAnimationFrame(tick);
      })`,
    });
    // 在采样期间模拟悬停/按住/松开
    await sleep(250);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y });
    await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x + 20, y: pos.y + 4 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x + 20, y: pos.y + 4, button: 'left', clickCount: 1 });
    await sleep(350);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x + 20, y: pos.y + 4, button: 'left', clickCount: 1 });
    const rafRaw = await rafPromise;
    const raf = rafRaw?.result?.value ?? rafRaw;
    const renderer = await evaluate(`(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'none'; const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })()`);
    return { chrome: version.Browser, headlessFlags: ['--headless=new', '--disable-gpu'], renderer, readyApproxMs: readyAt, navigation: nav, rafDuringInteraction: raf };
  } finally {
    try { ws?.close(); } catch {}
    try { chrome.kill('SIGKILL'); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

try {
  report.bundle = measureBundle();
  report.trace = measureTrace();
  report.cdp = await measureCdp();
  report.machine.loadavgEnd = os.loadavg().map((x) => Number(x.toFixed(2)));
  report.ok = true;
} catch (e) {
  report.errors.push(String(e?.stack ?? e));
  console.error('ERROR', e);
}

const fmtBytes = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
const md = [
  '# 性能观测记录',
  '',
  `- 时间（UTC）：${report.timestamp}`,
  `- 命令：\`${report.command}\``,
  `- 机器：${report.machine.platform}，${report.machine.cpus} cores，${report.machine.cpuModel}，loadavg ${report.machine.loadavgStart?.join(' / ')} → ${report.machine.loadavgEnd?.join(' / ') ?? 'n/a'}`,
  `- 结论：${report.ok ? '采集成功（仅作观测基线，不作真机帧率结论）' : '采集失败'}`,
  '',
  '> 限制：无头 Chrome 走 SwiftShader 软件渲染；本机为共享开发机。以下数字仅用于同机复跑对比，不能用软件渲染帧时间判定 60fps 或验证真机手感。真机请运行 `NSH_FPS=1 nsh run preview/App.tsx --fps`。',
  '',
];
if (report.bundle) {
  const b = report.bundle;
  md.push('## 打包体积', '', `- 产物目录：\`${b.appDir}\`，${b.files} 个文件，原始 ${fmtBytes(b.totalBytes)}（${b.totalBytes} bytes），gzip 估算 ${fmtBytes(b.gzipEstimateBytes)}`, '', '| 文件 | 原始 bytes | gzip/压缩 bytes |', '|---|---|---|', ...b.topFiles.map((f) => `| ${f.file} | ${f.bytes} | ${f.gzipBytes ?? f.compressedBytes ?? '-'} |`), '');
}
if (report.trace) {
  const t = report.trace;
  md.push('## `nsh test preview --trace`', '', `- ${t.testsSummary ?? ''}`, `- ${t.bundleLine ?? ''}`, `- 首帧：eval ${t.firstFrame?.evalUs} µs，total ${t.firstFrame?.totalUs} µs`, `- 初始 commit：${t.initialCommit?.ops} ops / ${t.initialCommit?.us} µs / ${t.initialCommit?.mountItems} mount items`, `- 交互步骤总数：${t.stepCount}，perf commit 记录：${t.commitCount}`, '', '| 步骤 | items | ops | commit µs | list js µs | mount items | turn µs | event js µs |', '|---|---|---|---|---|---|---|---|', ...Object.entries(t.selectedSteps).map(([k, s]) => `| ${k} | ${s?.items ?? '-'} | ${s?.commit?.ops ?? '-'} | ${s?.commit?.us ?? '-'} | ${s?.commit?.listJsUs ?? '-'} | ${s?.commit?.mountItems ?? '-'} | ${s?.turnUs ?? '-'} | ${s?.eventJsUs ?? '-'} |`), '');
}
if (report.cdp) {
  const c = report.cdp;
  const n = c.navigation;
  const r = c.rafDuringInteraction;
  md.push('## CDP 加载与帧间隔（无头 SwiftShader）', '', `- Chrome：${c.chrome}（${c.headlessFlags.join(' ')}）`, `- WebGL 渲染器：${c.renderer}`, `- 页面可交互近似耗时（导航 → 可查到「确认操作」且出现 shader canvas）：${c.readyApproxMs} ms（轮询粒度 50ms）`, `- 导航计时：responseEnd ${n.responseEndMs} ms，DOMContentLoaded ${n.domContentLoadedMs} ms，load ${n.loadEventMs} ms`, `- 资源：` + (n.wasmResources.map((x) => `${x.name} ${x.durationMs}ms/${x.decodedBodySize}B`).join('；') || '无'), `- 交互采样期间 rAF：${r.frames} 帧 / ${r.durationMs}ms，mean ${r.meanMs} ms，median ${r.medianMs} ms，p90 ${r.p90Ms} ms，p99 ${r.p99Ms} ms，max ${r.maxMs} ms`, '- 说明：rAF 间隔受 SwiftShader 软件渲染与采样期间 CDP 驱动事件影响，仅作粗略观测。', '');
}
md.push('## 限制与真机验收建议', '', ...report.caveats.map((c) => `- ${c}`), '');
if (report.errors.length) md.push('## 错误', '', ...report.errors.map((e) => '- ' + e), '');
fs.writeFileSync(prefix + '.json', JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(prefix + '.md', md.join('\n') + '\n');
console.log(report.ok ? 'perf record OK' : 'perf record FAILED');
console.log(`report -> ${path.relative(ROOT, prefix)}.{json,md}`);
if (report.bundle) console.log(`bundle: ${report.bundle.files} files, ${report.bundle.totalBytes} bytes (gzip ~${report.bundle.gzipEstimateBytes})`);
if (report.trace) console.log(`trace: firstFrame ${report.trace.firstFrame?.totalUs}µs, steps ${report.trace.stepCount}`);
if (report.cdp) console.log(`cdp: ready ~${report.cdp.readyApproxMs}ms, renderer ${report.cdp.renderer}, raf mean ${report.cdp.rafDuringInteraction.meanMs}ms`);
process.exit(report.ok ? 0 : 1);
