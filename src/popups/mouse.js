/* LUMIR · popups/mouse.js — popup "Chế độ chuột": giao diện + cài đặt (lưu localStorage 'lumir-m') + bản dịch riêng.
 *
 *   Normal : chuột = một ngón tay (nhấn = chạm, kéo = vuốt, cuộn = vuốt cuộn, chuột phải = Back, chuột giữa = Home).
 *   Look   : chuột "gắn vào góc nhìn" như game bắn súng — chuột bị khoá, dịch chuột = xoay camera; trái = bắn, phải = ngắm,
 *            Esc để thả chuột. Kết hợp với Game Key Mapping (WASD = joystick) để chơi như trên PC.
 *
 * Phần còn lại của app chỉ cần:
 *   Lumir.mouse.state            — { mode, sens, cam, fire, aim } (đối tượng sống)
 *   Lumir.mouse.bind({T, mode})  — nối dịch + sự kiện đổi chế độ
 *   Lumir.mouse.load()/render()  — nạp/vẽ lại · .hud(text|null) — dòng nhắc trên khung điện thoại
 *   Lumir.mouse.picking / .pick(pt) — đang chọn vị trí? / nhận điểm bấm trên màn hình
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
let picking = null, open = false;

const VI = {
  'Mouse mode': 'Chế độ chuột',
  'Normal': 'Thường',
  'Look': 'Góc nhìn',
  'Mouse acts as one finger: click to tap, drag to swipe.': 'Chuột là một ngón tay: nhấn để chạm, kéo để vuốt.',
  'Mouse is locked to the camera: move it to look around. Left click = fire, right click = aim. Press Esc to release.': 'Chuột bị khoá vào góc nhìn: dịch chuột để xoay camera. Chuột trái = bắn, chuột phải = ngắm. Nhấn Esc để thả chuột.',
  'Sensitivity': 'Độ nhạy',
  'Positions on screen': 'Vị trí trên màn hình',
  'Camera': 'Camera',
  'Fire': 'Bắn',
  'Aim': 'Ngắm',
  'Click the spot on the phone screen': 'Bấm vào điểm trên màn hình điện thoại',
  'Pick where your finger rests to turn the camera, and where the fire / aim buttons are in the game.': 'Chọn nơi ngón tay đặt để xoay camera, và vị trí nút bắn / ngắm trong game.',
  'Look mode — Esc to release': 'Chế độ góc nhìn — Esc để thả chuột',
  'Click the screen to lock the mouse': 'Bấm vào màn hình để khoá chuột',
  'Position saved': 'Đã lưu vị trí',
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
    <div class="qp-f">
      <span class="qp-l"><span data-t="Positions on screen">Positions on screen</span></span>
      <div class="mp-pos" id="mpPos" role="group" aria-label="Positions on screen">
        <button data-p="cam" data-t="Camera">Camera</button><button data-p="fire" data-t="Fire">Fire</button><button data-p="aim" data-t="Aim">Aim</button>
      </div>
      <div class="qp-d" id="mpPN"></div>
    </div>
  </div>
</div>`;
if (!document.getElementById('mp')) document.body.insertAdjacentHTML('beforeend', HTML);

function load() { try { Object.assign(state, C.sanitize(JSON.parse(localStorage.getItem('lumir-m') || '{}'))); } catch (_) {} }
function save() { try { localStorage.setItem('lumir-m', JSON.stringify(state)); } catch (_) {} }

/* Ba vòng đánh dấu vị trí trên màn hình điện thoại: chỉ hiện khi popup đang mở ở chế độ Look */
const PT = { cam: 'Camera', fire: 'Fire', aim: 'Aim' };
function drawPts() {
  const ph = $('#phone'); if (!ph) return;
  let box = $('#lkPts'); if (!box) { box = document.createElement('div'); box.id = 'lkPts'; ph.appendChild(box); }
  const vis = state.mode === 'look' && open;
  box.hidden = !vis;
  box.innerHTML = vis ? Object.keys(PT).map(k => `<i class="lk-pt lk-${k}${picking === k ? ' pick' : ''}" style="left:${state[k].x * 100}%;top:${state[k].y * 100}%">${T(PT[k])}</i>`).join('') : '';
}
function render() {
  const look = state.mode === 'look';
  $$('#mpSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
  $('#mpD').textContent = T(look ? 'Mouse is locked to the camera: move it to look around. Left click = fire, right click = aim. Press Esc to release.' : 'Mouse acts as one finger: click to tap, drag to swipe.');
  $('#mpL').hidden = !look;
  $('#mpS').value = state.sens; $('#mpSV').textContent = state.sens + '%';
  $$('#mpPos button').forEach(b => b.classList.toggle('on', b.dataset.p === picking));
  $('#mpPN').textContent = picking ? T('Click the spot on the phone screen') : T('Pick where your finger rests to turn the camera, and where the fire / aim buttons are in the game.');
  const rb = $('.rb[data-t=mouse]'); if (rb) rb.classList.toggle('lk', look);
  drawPts();
}
function setMode(m) {
  if (m === state.mode) return;
  state.mode = m; picking = null; save(); render(); hooks.mode(m);
}

$('#mpSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); });
$('#mpS').addEventListener('input', e => { state.sens = +e.target.value; $('#mpSV').textContent = state.sens + '%'; });
$('#mpS').addEventListener('change', save);
$('#mpPos').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  picking = picking === b.dataset.p ? null : b.dataset.p; render();
});

/* Nhận điểm bấm trên màn hình điện thoại (phone.js gọi khi đang chọn vị trí). Trả true nếu đã dùng điểm đó. */
function pick(pt) {
  if (!picking) return false;
  state[picking] = C.sanitize({ [picking]: { x: pt[0], y: pt[1] } })[picking];
  picking = null; save(); render(); return true;
}

/* Dòng nhắc nhỏ trên đầu khung điện thoại */
function hud(text) {
  const ph = $('#phone'); if (!ph) return;
  let h = $('#lkHud'); if (!h) { h = document.createElement('div'); h.id = 'lkHud'; h.className = 'lk-hud'; ph.appendChild(h); }
  h.hidden = !text; h.textContent = text || '';
}

/* outside:false — bấm lên màn hình điện thoại để chọn vị trí không được làm popup đóng */
L.popups.register({ id: 'mouse', el: '#mp', button: 'mouse', handle: '.qp-h', persist: 'mp', outside: false,
  onShow() { open = true; drawPts(); }, onHide() { open = false; picking = null; render(); } });
L.mouse = { state, vi: VI, load, render, hud, pick, setMode, bind(h) { Object.assign(hooks, h); }, get picking() { return picking; } };
})();
