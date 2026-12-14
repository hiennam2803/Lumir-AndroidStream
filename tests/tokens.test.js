'use strict';
/* Giữ chất lượng đọc được của giao diện: mọi cặp chữ/nền trong tokens.css phải đạt WCAG AA ở cả theme tối và sáng.
   Đổi màu trong tokens.css mà làm tụt tương phản thì test này đỏ. Không cần dependency. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles', 'tokens.css'), 'utf8');
const vars = re => { const m = css.match(re); assert.ok(m, 'không tìm thấy khối token'); const o = {}; for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) o[k] = v; return o; };
const dark = vars(/:root\{([\s\S]*?)\n\}/);
const light = { ...dark, ...vars(/\[data-theme=light\]\{([\s\S]*?)\n\}/) };
const lin = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
const lum = h => { const n = parseInt(h.slice(1), 16); return .2126 * lin(n >> 16) + .7152 * lin((n >> 8) & 255) + .0722 * lin(n & 255); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const PAIRS = [['tx', 'bg'], ['tx', 's1'], ['tx', 's3'], ['tx2', 'bg'], ['tx2', 's1'], ['tx2', 's2'], ['tx2', 's3'], ['tx2', 'sel'],
  ['tx3', 'bg'], ['tx3', 's1'], ['tx3', 's2'], ['ac', 's1'],['ok', 's1'],['ok', 'bg'], ['ac', 'bg'], ['ac2', 's1'], ['err', 's1'], ['warn', 's1'], ['onac', 'ac'], ['onac', 'achv']];
for (const [name, t] of [['tối', dark], ['sáng', light]])
  test(`tokens.css: tương phản chữ ≥ 4.5:1 ở theme ${name}`, () => {
    const bad = PAIRS.filter(([f, b]) => ratio(t[f], t[b]) < 4.5).map(([f, b]) => `${f} trên ${b} = ${ratio(t[f], t[b]).toFixed(2)}`);
    assert.deepEqual(bad, []);
  });
test('tokens.css: theme sáng định nghĩa lại đủ các token bề mặt/chữ (không sót màu tối)', () => {
  const lightOnly = vars(/\[data-theme=light\]\{([\s\S]*?)\n\}/);
  for (const k of ['bg', 's1', 's2', 's3', 'bd', 'tx', 'tx2', 'tx3', 'ac', 'onac', 'err', 'warn']) assert.ok(lightOnly[k], 'theme sáng thiếu --' + k);
});
