/* LUMIR · popups/mouse.js — popup "Chế độ chuột": giao diện + cài đặt (lưu localStorage 'lumir-m') + bản dịch riêng.
 *
 *   Thường : chuột = một ngón tay (nhấn = chạm, kéo = vuốt, cuộn = vuốt cuộn, chuột phải = Back, chuột giữa = Home).
 *   Góc nhìn: chuột "dính vào màn hình" như Minecraft / game bắn súng — chuột bị khoá, dịch chuột = xoay camera,
 *            chuột trái / phải = chạm-giữ tại tâm màn hình. Esc = về chuột thường.
 *   Phím tắt chuyển qua lại: Shift hoặc Ctrl + chuột giữa (bắt ở phone.js, gọi Lumir.mouse.toggle()).
 *
 * Phần còn lại của app chỉ cần:
 *   Lumir.mouse.state            — { mode, sens } (đối tượng sống)
 *   Lumir.mouse.bind({T, mode})  — nối dịch + sự kiện đổi chế độ
 *   Lumir.mouse.load()/render()  — nạp/vẽ lại · .hud(text|null) — dòng nhắc trên khung điện thoại · .toggle() — đổi chế độ
 *   Lumir.mouse.vi               — chuỗi dịch tiếng Việt để từ điển cửa sổ gộp vào
 */
(() => {
'use strict';
const L = (window.Lumir = window.Lumir || {});
const C = window.LumirLookCore;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

const state = C.sanitize(null);
const hooks = { T: k => k, mode() {} };
const T = (...a) => hooks.T(...a);

const VI = {
  'Mouse mode': 'Chế độ chuột',
  'Normal': 'Thường',
  'Look': 'Góc nhìn',
  'Mouse acts as one finger: click to tap, drag to swipe.': 'Chuột là một ngón tay: nhấn để chạm, kéo để vuốt.',
  'The mouse sticks to the screen: move it to look around. Left / right click = tap and hold at the centre. Scroll wheel = next / previous hotbar slot (keys 1–9 in Game Key Mapping). Esc goes back to the normal mouse.': 'Chuột dính vào màn hình: dịch chuột để xoay camera. Chuột trái / phải = chạm và giữ ở tâm màn hình. Con lăn = ô vật phẩm kế tiếp / trước (phím 1–9 trong Game Key Mapping). Esc để về chuột thường.',
  'Sensitivity': 'Độ nhạy',
  'Shift / Ctrl + middle click switches mode': 'Shift / Ctrl + chuột giữa để đổi chế độ',
  'Look mode — Esc for normal mouse': 'Chế độ góc nhìn — Esc để về chuột thường',
  'Click the screen to lock the mouse': 'Bấm vào màn hình để khoá chuột',
  'Look mode on': 'Đã bật chế độ góc nhìn',
  'Normal mode on': 'Đã về chế độ thường',
  'Scroll wheel needs Game Key Mapping on, with keys 1–9 set on the hotbar slots': 'Con lăn cần bật Game Key Mapping và gán phím 1–9 cho các ô vật phẩm',
  'Mouse lock is not available here': 'Không khoá được chuột trên hệ thống này'
};

const HTML = `
<div class="qp" id="mp" role="dialog" aria-label="Mouse mode" hidden>
  <div class="qp-h" data-t="Mouse mode">Mouse mode</div>
  <div class="qp-seg" id="mpSeg">
    <button data-m="normal" data-t="Normal">Normal</button>
    <button data-m="look" data-t="Look">Look</button>
  </div>
  <div class="qp-d" id="mpD"></div>
  <div class="qp-c" id="mpL" hidden>
    <label><span class="qp-l"><span data-t="Sensitivity">Sensitivity</span><b id="mpSV"></b></span>
      <input type="range" id="mpS" min="${C.SENS.min}" max="${C.SENS.max}" step="5"></label>
  </div>
  <div class="mp-key"><kbd>Shift</kbd><i>/</i><kbd>Ctrl</kbd><i>+</i><kbd>●</kbd><span data-t="Shift / Ctrl + middle click switches mode">Shift / Ctrl + middle click switches mode</span></div>
</div>`;
if (!document.getElementById('mp')) document.body.insertAdjacentHTML('beforeend', HTML);

function load() { try { Object.assign(state, C.sanitize(JSON.parse(localStorage.getItem('lumir-m') || '{}'))); } catch (_) {} }
function save() { try { localStorage.setItem('lumir-m', JSON.stringify(state)); } catch (_) {} }

function render() {
  const look = state.mode === 'look';
  $$('#mpSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
  $('#mpD').textContent = T(look ? 'The mouse sticks to the screen: move it to look around. Left / right click = tap and hold at the centre. Scroll wheel = next / previous hotbar slot (keys 1–9 in Game Key Mapping). Esc goes back to the normal mouse.' : 'Mouse acts as one finger: click to tap, drag to swipe.');
  $('#mpL').hidden = !look;
  $('#mpS').value = state.sens; $('#mpSV').textContent = state.sens + '%';
  const rb = $('.rb[data-t=mouse]'); if (rb) rb.classList.toggle('lk', look);
}
function setMode(m) {
  if (m === state.mode) return;
  state.mode = m; save(); render(); hooks.mode(m);
}
const toggle = () => { setMode(state.mode === 'look' ? 'normal' : 'look'); return state.mode; };

$('#mpSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); });
$('#mpS').addEventListener('input', e => { state.sens = +e.target.value; $('#mpSV').textContent = state.sens + '%'; });
$('#mpS').addEventListener('change', save);

/* Dòng nhắc nhỏ trên đầu khung điện thoại */
function hud(text) {
  const ph = $('#phone'); if (!ph) return;
  let h = $('#lkHud'); if (!h) { h = document.createElement('div'); h.id = 'lkHud'; h.className = 'lk-hud'; ph.appendChild(h); }
  h.hidden = !text; h.textContent = text || '';
}

L.popups.register({ id: 'mouse', el: '#mp', button: 'mouse', handle: '.qp-h', persist: 'mp', outside: true });
L.mouse = { state, vi: VI, load, render, hud, setMode, toggle, bind(h) { Object.assign(hooks, h); } };
})();