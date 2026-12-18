'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/scripts/mouselook-core.js');

const cfg = (o = {}) => () => ({ cam: { x: 0.7, y: 0.5 }, sens: 100, ...o });
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);

test('sanitize: giá trị hỏng về mặc định, độ nhạy được kẹp vào khoảng hợp lệ, chỉ còn mode + sens', () => {
  const d = C.sanitize(null);
  assert.deepEqual(d, { mode: 'normal', sens: 100 });
  assert.deepEqual(C.sanitize({ mode: 'look', sens: 9999, cam: { x: 1 }, fire: 1 }), { mode: 'look', sens: C.SENS.max });
  assert.equal(C.sanitize({ sens: -5 }).sens, C.SENS.min);
  assert.equal(C.sanitize({ mode: 'weird' }).mode, 'normal');
});

test('không còn cài đặt vị trí: camera mặc định ở nửa phải, điểm chạm là tâm màn hình', () => {
  assert.deepEqual(C.DEF.tap, { x: 0.5, y: 0.5 });
  assert.ok(C.DEF.cam.x > 0.5 && C.DEF.cam.x < 0.9);
  const L = C.createLook(() => ({ sens: 100 }));       /* không truyền cam → dùng mặc định */
  const d = L.move(3, 0, 0.45, 0)[0];
  assert.equal(d.p, 'down'); near(d.x, C.DEF.cam.x); near(d.y, C.DEF.cam.y);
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
  const cam = { x: 0.5, y: 0.5 }, L = C.createLook(cfg({ cam }));
  L.move(1, 0, 0.45, 0);
  const out = L.move(900, 0, 0.45, 10);        /* 900px ≈ 0,99 chiều rộng > nửa hộp 0,4 */
  assert.deepEqual(out.map(a => a.p), ['move', 'up', 'down']);
  near(out[0].x, cam.x + C.BOX); near(out[2].x, cam.x); near(out[2].y, cam.y);
  assert.equal(L.down, true);
  assert.deepEqual(L.move(5, 0, 0.45, 20).map(a => a.p), ['move']);   /* sau khi đặt lại vẫn trượt tiếp bình thường */
});

test('hộp an toàn đủ lớn: một cú lia chuột vừa (~300px) không bị nhấc ngón giữa chừng', () => {
  const L = C.createLook(() => ({ sens: 100 }));
  const ps = [];
  for (let i = 0; i < 6; i++) ps.push(...L.move(50, 0, 1.8, i * 8).map(a => a.p));
  assert.ok(!ps.includes('up'), ps.join(','));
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

test('nút chuột: trái/phải = hai ngón riêng; giữa/khác = không; id < 1000 và khác nhau', () => {
  assert.equal(C.buttonRole(0), 'left'); assert.equal(C.buttonRole(2), 'right');
  assert.equal(C.buttonRole(1), null); assert.equal(C.buttonRole(4), null);
  assert.ok(C.roleId('left') < 1000 && C.roleId('right') < 1000 && C.roleId('left') !== C.roleId('right'));
  assert.equal(C.roleId(null), null);
});

test('nextSlot: vòng tròn 1..9, bỏ qua ô chưa gán, null nếu không gán ô nào', () => {
  const all = () => true;
  assert.equal(C.nextSlot(1, 1, all), 2); assert.equal(C.nextSlot(9, 1, all), 1);
  assert.equal(C.nextSlot(1, -1, all), 9); assert.equal(C.nextSlot(5, -1, all), 4);
  const some = new Set([2, 5, 9]), has = n => some.has(n);
  assert.equal(C.nextSlot(1, 1, has), 2); assert.equal(C.nextSlot(2, 1, has), 5);
  assert.equal(C.nextSlot(9, 1, has), 2); assert.equal(C.nextSlot(2, -1, has), 9);
  assert.equal(C.nextSlot(5, 1, n => n === 5), 5);        /* chỉ có một ô → ở nguyên */
  assert.equal(C.nextSlot(3, 1, () => false), null);
  assert.equal(C.nextSlot(NaN, 1, all), 2); assert.equal(C.nextSlot(99, 1, all), 1);   /* cur hỏng/ngoài khoảng được kẹp */
});

test('createWheel: một nấc chuột = một bước; touchpad cộng dồn; đổi chiều thì bỏ phần cũ', () => {
  const w = C.createWheel();
  assert.equal(w.feed(100), 1); assert.equal(w.feed(-100), -1); assert.equal(w.feed(0), 0);
  assert.equal(w.feed(500), 1);                            /* một sự kiện lớn vẫn chỉ một bước */
  assert.equal(w.feed(20), 0); assert.equal(w.feed(20), 0); assert.equal(w.feed(25), 1);   /* 65 cộng dồn ≥ 60 */
  assert.equal(w.feed(55), 0); assert.equal(w.feed(-20), 0); assert.equal(w.feed(-45), -1);  /* đổi chiều: bỏ 55 cũ, đếm lại từ -20 → -65 ≥ 60 */
  assert.equal(w.feed(NaN), 0); w.reset(); assert.equal(w.feed(30), 0);
});