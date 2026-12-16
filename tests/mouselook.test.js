'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/scripts/mouselook-core.js');

const cfg = (o = {}) => () => ({ cam: { x: 0.7, y: 0.5 }, sens: 100, ...o });
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);

test('sanitize: giá trị hỏng về mặc định, số được kẹp vào khoảng hợp lệ', () => {
  const d = C.sanitize(null);
  assert.equal(d.mode, 'normal'); assert.equal(d.sens, 100);
  const s = C.sanitize({ mode: 'look', sens: 9999, cam: { x: 5, y: -3 }, fire: 'x', aim: { x: NaN, y: 0.3 } });
  assert.equal(s.mode, 'look'); assert.equal(s.sens, C.SENS.max);
  assert.ok(s.cam.x <= 0.98 && s.cam.y >= 0.02);
  assert.deepEqual(s.fire, C.DEF.fire); assert.equal(s.aim.x, C.DEF.aim.x); assert.equal(s.aim.y, 0.3);
  assert.equal(C.sanitize({ mode: 'weird' }).mode, 'normal');
});

test('lần dịch chuột đầu tiên: chạm xuống đúng điểm camera rồi trượt', () => {
  const L = C.createLook(cfg());
  const out = L.move(10, 0, 0.45, 0);
  assert.deepEqual(out.map(a => a.p), ['down', 'move']);
  near(out[0].x, 0.7); near(out[0].y, 0.5);
  near(out[1].x, 0.7 + 10 * C.BASE); near(out[1].y, 0.5);
  assert.equal(L.down, true);
});

test('dịch chuột bằng 0 thì không gửi gì (không tạo ngón thừa)', () => {
  const L = C.createLook(cfg());
  assert.deepEqual(L.move(0, 0, 0.45, 0), []); assert.equal(L.down, false);
});

test('độ nhạy tỉ lệ thuận; trục dọc nhân tỉ lệ khung để quãng vật lý bằng nhau', () => {
  const a = C.createLook(cfg({ sens: 100 })), b = C.createLook(cfg({ sens: 200 }));
  const xa = a.move(8, 0, 0.5, 0).pop().x - 0.7, xb = b.move(8, 0, 0.5, 0).pop().x - 0.7;
  near(xb, xa * 2);
  const v = C.createLook(cfg()), h = C.createLook(cfg());
  near(v.move(0, 8, 0.5, 0).pop().y - 0.5, 8 * C.BASE * 0.5);
  near(h.move(0, 8, 2, 0).pop().y - 0.5, 8 * C.BASE * 2);
});

test('chạm rìa hộp an toàn: move → up → down lại điểm neo (xoay vô hạn)', () => {
  const L = C.createLook(cfg());
  L.move(1, 0, 0.45, 0);
  const out = L.move(400, 0, 0.45, 10);        /* 400px ≈ 0,44 chiều rộng > nửa hộp 0,2 */
  assert.deepEqual(out.map(a => a.p), ['move', 'up', 'down']);
  near(out[0].x, 0.7 + C.BOX); near(out[2].x, 0.7); near(out[2].y, 0.5);
  assert.equal(L.down, true);
  assert.deepEqual(L.move(5, 0, 0.45, 20).map(a => a.p), ['move']);   /* sau khi đặt lại vẫn trượt tiếp bình thường */
});

test('mọi toạ độ phát ra luôn nằm trong 0..1', () => {
  const L = C.createLook(cfg({ cam: { x: 0.98, y: 0.02 } }));
  for (let i = 0; i < 50; i++) for (const a of L.move(i % 2 ? 300 : -300, i % 3 ? 300 : -300, 0.45, i)) {
    assert.ok(a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1, JSON.stringify(a));
  }
});

test('idle: chuột đứng yên đủ lâu thì nhấc ngón một lần; chưa đủ lâu thì không', () => {
  const L = C.createLook(cfg());
  L.move(3, 0, 0.45, 100);
  assert.deepEqual(L.idle(100 + C.IDLE_MS - 1), []);
  const u = L.idle(100 + C.IDLE_MS);
  assert.deepEqual(u.map(a => a.p), ['up']); assert.equal(L.down, false);
  assert.deepEqual(L.idle(1000), []);
  assert.deepEqual(L.move(3, 0, 0.45, 1100).map(a => a.p), ['down', 'move']);   /* dịch tiếp → chạm lại từ điểm neo */
});

test('release: nhấc ngón nếu đang chạm, không làm gì nếu không', () => {
  const L = C.createLook(cfg());
  assert.deepEqual(L.release(), []);
  L.move(3, 0, 0.45, 0);
  assert.deepEqual(L.release().map(a => a.p), ['up']); assert.equal(L.down, false);
});

test('đổi điểm camera khi đang chạy: lần chạm kế tiếp dùng điểm mới', () => {
  const c = { cam: { x: 0.6, y: 0.4 }, sens: 100 }, L = C.createLook(() => c);
  L.move(1, 0, 0.45, 0); L.release();
  c.cam = { x: 0.8, y: 0.3 };
  const d = L.move(1, 0, 0.45, 1)[0];
  near(d.x, 0.8); near(d.y, 0.3);
});

test('nút chuột: trái = bắn, phải = ngắm, giữa/khác = không; id ngón < 1000 và khác nhau', () => {
  assert.equal(C.buttonRole(0), 'fire'); assert.equal(C.buttonRole(2), 'aim');
  assert.equal(C.buttonRole(1), null); assert.equal(C.buttonRole(4), null);
  assert.ok(C.roleId('fire') < 1000 && C.roleId('aim') < 1000 && C.roleId('fire') !== C.roleId('aim'));
  assert.equal(C.roleId(null), null);
});
