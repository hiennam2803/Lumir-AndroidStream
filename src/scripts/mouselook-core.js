/* LUMIR · Mouse Look — lõi thuần (không DOM, không Tauri) nên test được bằng Node.
   Chế độ "chuột gắn vào góc nhìn" (kiểu game bắn súng): chuột bị khoá, di chuyển chuột = xoay camera trong game.
   Điện thoại không có chuột nên ta giả lập bằng MỘT ngón tay đặt ở "vùng camera": chạm xuống tại điểm neo,
   chuột dịch bao nhiêu thì ngón trượt bấy nhiêu. Ngón trượt chạm rìa hộp an toàn quanh điểm neo thì nhấc lên và
   đặt lại đúng điểm neo (xoay vô hạn); chuột đứng yên một lúc thì nhấc ngón để không bị "kẹt ngón". */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LumirLookCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* Toạ độ chuẩn hoá 0..1 trên khung hình điện thoại (cùng hệ với touch_event / touch_pointer). */
const DEF = { mode: 'normal', sens: 100, cam: { x: 0.72, y: 0.5 }, fire: { x: 0.87, y: 0.68 }, aim: { x: 0.92, y: 0.46 } };
const SENS = { min: 20, max: 300 };
const IDLE_MS = 140;          /* chuột đứng yên bao lâu thì nhấc ngón camera */
const BOX = 0.2;              /* nửa cạnh hộp an toàn (theo chiều rộng khung) */
const BASE = 0.0011;          /* quãng ngón trượt (đơn vị = chiều rộng khung) cho mỗi px chuột ở độ nhạy 100% */
const EDGE = 0.02;
const FIRE_ID = 999, AIM_ID = 998;   /* id ngón riêng cho nút bắn / ngắm; ánh xạ phím dùng id thấp hơn (touch_pointer < 1000) */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const pos = (p, d) => ({ x: clamp(num(p && p.x, d.x), EDGE, 1 - EDGE), y: clamp(num(p && p.y, d.y), EDGE, 1 - EDGE) });

/* Kiểm tra/chuẩn hoá cài đặt đọc từ localStorage: giá trị hỏng → về mặc định. */
function sanitize(v) {
  v = v && typeof v === 'object' ? v : {};
  return {
    mode: v.mode === 'look' ? 'look' : 'normal',
    sens: clamp(Math.round(num(v.sens, DEF.sens)), SENS.min, SENS.max),
    cam: pos(v.cam, DEF.cam), fire: pos(v.fire, DEF.fire), aim: pos(v.aim, DEF.aim)
  };
}

/* Nút chuột → hành động trong chế độ Look: trái = bắn, phải = ngắm, giữa = Home (xử lý ở phone.js). */
const buttonRole = b => (b === 0 ? 'fire' : b === 2 ? 'aim' : null);
const roleId = r => (r === 'fire' ? FIRE_ID : r === 'aim' ? AIM_ID : null);

/* Bộ máy camera: getCfg() trả về { cam:{x,y}, sens } hiện hành (cài đặt có thể đổi khi đang chạy). */
function createLook(getCfg) {
  let down = false, x = 0, y = 0, last = 0;
  const up = () => { down = false; return [{ p: 'up', x, y }]; };
  return {
    get down() { return down; },
    /* dx,dy: px chuột vừa dịch · aspect: rộng/cao của khung điện thoại trên màn hình · now: ms */
    move(dx, dy, aspect, now) {
      const cfg = getCfg(), a = cfg.cam, k = BASE * (cfg.sens / 100), ar = aspect > 0 ? aspect : 0.45, out = [];
      if (!dx && !dy) return out;
      if (!down) { x = a.x; y = a.y; down = true; out.push({ p: 'down', x, y }); }
      x += dx * k; y += dy * k * ar; last = now;
      const rx = BOX, ry = Math.min(0.45, BOX * ar);
      const x0 = clamp(a.x - rx, EDGE, 1 - EDGE), x1 = clamp(a.x + rx, EDGE, 1 - EDGE);
      const y0 = clamp(a.y - ry, EDGE, 1 - EDGE), y1 = clamp(a.y + ry, EDGE, 1 - EDGE);
      if (x < x0 || x > x1 || y < y0 || y > y1) {      /* chạm rìa: nhấc ngón rồi đặt lại điểm neo */
        x = clamp(x, x0, x1); y = clamp(y, y0, y1);
        out.push({ p: 'move', x, y });
        out.push(...up());
        x = a.x; y = a.y; down = true; out.push({ p: 'down', x, y });
      } else out.push({ p: 'move', x, y });
      return out;
    },
    /* Gọi định kỳ: chuột đứng yên đủ lâu thì nhấc ngón camera. */
    idle(now) { return down && now - last >= IDLE_MS ? up() : []; },
    /* Nhả khoá chuột / đổi chế độ / mất kết nối: nhấc ngón nếu đang chạm. */
    release() { return down ? up() : []; }
  };
}

return { DEF, SENS, IDLE_MS, BOX, BASE, FIRE_ID, AIM_ID, sanitize, buttonRole, roleId, createLook };
});
