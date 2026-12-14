// E2E giao diện: cửa sổ chính (mock Tauri) + cửa sổ điện thoại ở cỡ nhỏ nhất. Chạy: node tests/e2e-ui.mjs
// Cần playwright (như e2e-keymap.mjs); biến PW_MODULE trỏ tới module nếu cài toàn cục.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const srv = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const t = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(f)] || 'application/octet-stream';
  r.writeHead(200, { 'content-type': t }); fs.createReadStream(f).pipe(r);
}).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}`;

const MAIN_MOCK = () => {
  const mk = (id, kind, name, status, extra = {}) => ({ id, kind, name, model: 'Model ' + name, android: '14', serial: id, resolution: '1080×2400', status, ...extra });
  window.__DEV = [mk('A1', 'usb', 'Pixel', 'connected'), mk('B2', 'usb', 'Galaxy', 'disconnected'), mk('C3', 'usb', 'Redmi', 'unauthorized', { message: 'Unlock the phone and allow USB debugging.' }),
    mk('D4', 'usb', 'Emu', 'error', { message: 'Device is offline. Unplug the cable and plug it in again.' }), mk('192.168.1.42:5555', 'lan', 'Tablet', 'connected')];
  window.__TAURI__ = {
    core: { Channel: class { set onmessage(_) {} }, invoke: async cmd => cmd === 'list_devices' ? window.__DEV : cmd === 'adb_status' ? { ready: true, path: 'adb', version: 'v' } : cmd === 'discover_lan' ? [] : null },
    event: { listen: async () => () => {} },
    window: { getCurrentWindow: () => ({ startDragging: async () => {}, toggleMaximize: async () => {}, minimize: async () => {}, close: async () => {}, isMaximized: async () => false, onResized: async () => () => {} }) },
  };
};
const PHONE_MOCK = () => {
  window.__TAURI__ = {
    core: { Channel: class { set onmessage(_) {} }, invoke: async c => c === 'phone_context' ? { serial: 'T', device: { status: 'connected', name: 'Test', resolution: '1080×2400', serial: 'T' } } : c === 'keymap_load' ? '' : null },
    window: { getCurrentWindow: () => ({ label: 'x', minimize() {}, close() {}, startDragging: async () => {}, onResized: async () => () => {}, isMaximized: async () => false }) },
    event: { listen: async () => () => {} },
  };
};

let pass = 0, fail = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', String(e.message || e).split('\n').slice(0, 5).join('\n      ')); } }
const browser = await chromium.launch({ args: ['--no-sandbox'] });
async function open(page, vp, mock, init) {
  const p = await browser.newPage({ viewport: vp }); const errs = []; p.__errs = errs;
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  if (mock) await p.addInitScript(mock); if (init) await p.addInitScript(init);
  await p.goto(BASE + '/' + page); await p.waitForTimeout(450); return p;
}

console.log('UI — cửa sổ chính\n');
const m = await open('index.html', { width: 900, height: 560 }, MAIN_MOCK);
await t('không lỗi console; không tràn ngang ở cỡ tối thiểu 900×560', async () => {
  assert.deepEqual(m.__errs, []);
  const o = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: [...document.querySelectorAll('.panel.act .dev')].filter(e => e.scrollWidth > e.clientWidth + 1).length }));
  assert.equal(o.sw, o.cw); assert.equal(o.over, 0);
});
await t('header: có 3 nút cửa sổ (Thu nhỏ/Phóng to/Đóng); bộ lọc nằm ở thanh bên, không còn trong header', async () => {
  assert.equal(await m.$$eval('header .wc', a => a.length), 3);
  assert.equal(await m.$$eval('header #flt', a => a.length), 0); assert.equal(await m.$$eval('aside #flt', a => a.length), 1);
});
await t('USB hiển thị đúng 4 thẻ + 5 trạng thái đúng data-s; "Open screen" là nút chính của thiết bị đã kết nối', async () => {
  assert.equal(await m.$$eval('.panel[data-t=usb] .dev', a => a.length), 4);
  assert.deepEqual(await m.$$eval('.panel[data-t=usb] .dev', a => a.map(e => e.dataset.s)), ['connected', 'disconnected', 'unauthorized', 'error']);
  assert.equal(await m.$eval('.dev[data-s=connected] [data-a=phone]', e => e.classList.contains('pri')), true);
  assert.equal(await m.$eval('.dev[data-s=connected] [data-a=disc]', e => e.classList.contains('pri')), false, 'Disconnect không tranh nút chính');
});
await t('mở rộng thẻ: đổi class tại chỗ (phần tử không bị dựng lại), aria-expanded đồng bộ, chọn chữ không bị mất', async () => {
  await m.evaluate(() => { window.__el = document.querySelector('.panel.act .dev'); });
  await m.click('.panel.act .dev [data-a=exp]');
  assert.equal(await m.evaluate(() => document.querySelector('.panel.act .dev') === window.__el), true, 'thẻ phải là cùng một phần tử DOM');
  assert.equal(await m.$eval('.panel.act .dev', e => e.classList.contains('open')), true);
  assert.equal(await m.$eval('.panel.act .dev [data-a=exp]', e => e.getAttribute('aria-expanded')), 'true');
  await m.click('.panel.act .dev [data-a=exp]');
  assert.equal(await m.$eval('.panel.act .dev [data-a=exp]', e => e.getAttribute('aria-expanded')), 'false');
});
await t('chọn thẻ: chỉ một thẻ .sel; bấm thẻ khác chuyển vùng chọn', async () => {
  await m.click('.panel.act .dev >> nth=1 >> .nm'); assert.equal(await m.$$eval('.dev.sel', a => a.length), 1);
  await m.click('.panel.act .dev >> nth=2 >> .nm'); assert.equal(await m.$eval('.dev.sel', e => e.dataset.s), 'unauthorized');
});
await t('bộ lọc + tab: Connected chỉ còn thiết bị đã kết nối; chuyển sang LAN hiện thẻ LAN', async () => {
  await m.click('#flt [data-f=connected]'); assert.equal(await m.$$eval('.panel[data-t=usb] .dev', a => a.length), 1);
  await m.click('.tab[data-t=lan]'); assert.equal(await m.$eval('.panel[data-t=lan]', e => e.classList.contains('act')), true);
  assert.equal(await m.$$eval('.panel[data-t=lan] .dev', a => a.length), 1);
  await m.click('#flt [data-f=all]'); await m.click('.tab[data-t=usb]');
});
await t('Settings: mở/đóng bằng Esc; công tắc đồng bộ aria-checked; đổi theme sáng', async () => {
  await m.click('#bSet'); assert.equal(await m.$eval('#ovSet', e => e.classList.contains('show')), true);
  assert.equal(await m.$eval('.tg', e => e.getAttribute('aria-checked')), 'true'); await m.click('.tg');
  assert.equal(await m.$eval('.tg', e => e.getAttribute('aria-checked')), 'false');
  await m.selectOption('#sTheme', { index: 1 }); assert.equal(await m.evaluate(() => document.documentElement.dataset.theme), 'light');
  await m.keyboard.press('Escape'); assert.equal(await m.$eval('#ovSet', e => e.classList.contains('show')), false);
});
await t('ngôn ngữ: chuyển Tiếng Việt dịch cả nút do bridge thêm (tooltip cửa sổ) và "Open screen"', async () => {
  await m.click('#bSet'); await m.selectOption('#sLang', { index: 1 }); await m.keyboard.press('Escape');
  assert.equal(await m.$eval('.dev[data-s=connected] [data-a=phone]', e => e.textContent.trim()), 'Mở màn hình');
  assert.equal(await m.$eval('.wc-min', e => e.getAttribute('aria-label')), 'Thu nhỏ');
});
await t('Add device: IP sai → ô nhập báo lỗi (.bad) và hộp thoại vẫn mở', async () => {
  await m.click('.tab[data-t=lan]'); await m.click('[data-a=add]'); await m.fill('#aIp', '192.168.1'); await m.click('#aOk');
  assert.equal(await m.$eval('#aIp', e => e.classList.contains('bad')), true); assert.equal(await m.$eval('#ovAdd', e => e.classList.contains('show')), true);
});
await t('không lỗi console sau toàn bộ thao tác', async () => assert.deepEqual(m.__errs, []));

console.log('\nUI — cửa sổ điện thoại\n');
const ph = await open('phone.html', { width: 300, height: 470 }, PHONE_MOCK);
await t('cỡ nhỏ nhất 300×470: mọi nút trên thanh dọc nằm trong cửa sổ (không bị cắt)', async () => {
  const r = await ph.evaluate(() => { const bs = [...document.querySelectorAll('#rail .rb')].map(b => b.getBoundingClientRect()); return { n: bs.length, maxBottom: Math.max(...bs.map(b => b.bottom)), minTop: Math.min(...bs.map(b => b.top)), minSize: Math.min(...bs.map(b => b.height)), vh: innerHeight }; });
  assert.ok(r.n >= 13); assert.ok(r.maxBottom <= r.vh, `nút cuối ở ${r.maxBottom} > ${r.vh}`); assert.ok(r.minTop >= 0); assert.ok(r.minSize >= 28, 'nút quá nhỏ: ' + r.minSize);
});
await t('khung điện thoại vuông góc (toạ độ chạm khớp điểm ảnh) trong khi cửa sổ bo góc', async () => {
  assert.equal(await ph.$eval('#phone', e => getComputedStyle(e).borderRadius), '0px');
  assert.notEqual(await ph.$eval('body', e => getComputedStyle(e).borderTopLeftRadius), '0px');
});
await t('toàn màn hình: bỏ bo góc và viền', async () => {
  await ph.evaluate(() => document.documentElement.classList.add('is-fullscreen'));
  assert.equal(await ph.$eval('body', e => getComputedStyle(e).borderTopLeftRadius), '0px');
  assert.equal(await ph.$eval('body', e => getComputedStyle(e).borderTopWidth), '0px');
});
await t('không lỗi console ở cửa sổ điện thoại', async () => assert.deepEqual(ph.__errs, []));

await browser.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
