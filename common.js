const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (n ?? 0).toLocaleString('ru-RU');
const L = 'ABCD';

function connect(h) {
  let ws, retry = null;
  const api = { send(o) { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(o)); return true; } };
  function open() {
    clearTimeout(retry); retry = null;
    // On GitHub Pages config.js sets window.GAME_SERVER = 'wss://…'; locally — same host.
    ws = new WebSocket(window.GAME_SERVER || ((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host));
    ws.onopen = () => h.open && h.open();
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } try { h[m.t] && h[m.t](m); } catch (err) { console.error(err); } };
    ws.onclose = () => { h.close && h.close(); if (!retry) retry = setTimeout(open, 1200); };
  }
  // Back from another app / screen lock: reconnect at once instead of waiting.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ws && ws.readyState > 1) { ws.onclose = null; open(); }
  });
  open();
  return api;
}

const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return n + ' ' + (m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c); };
const KINDS = { // the three boxes on the shelf
  millionaire: { mode: 'mill', cls: 'g-mill', name: 'Миллионер', start: 'startMill', size: g => plural(g.questions.length, 'вопрос', 'вопроса', 'вопросов') },
  melody: { mode: 'melody', cls: 'g-melody', name: 'Угадай мелодию', start: 'startMelody', size: g => plural(g.categories.length, 'категория', 'категории', 'категорий') },
  wheel: { mode: 'wheel', cls: 'g-wheel', name: 'Что? Где? Когда?', start: 'startWheel', size: g => plural(g.questions.length, 'конверт', 'конверта', 'конвертов') },
};
const gameClass = mode => (Object.values(KINDS).find(k => k.mode === mode) || {}).cls || '';

const ICONS = {
  x: '<path d="M5 5l14 14M19 5L5 19"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  edit: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>', turn: '<path d="M9 11V5a2 2 0 014 0v5l5 1a2 2 0 012 2l-1 7H10l-5-6a2 2 0 013-2z"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM17 8a6 6 0 010 8"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const lbRow = (p, i, meId) => `<div class="it ${p.online === false ? 'off' : ''} ${p.me || (meId && p.id === meId) ? 'me' : ''}">
  <span class="pos">${i}</span><span class="grow">${esc(p.name)}</span><span class="sc">${fmt(p.score)}</span></div>`;
function leaderboard(players, meId) {
  return players.length ? '<div class="lb">' + players.map((p, i) => lbRow(p, i + 1, meId)).join('') + '</div>' : '<p class="mute">Пока никого нет</p>';
}

// Final screen: top three on stands (2nd, 1st, 3rd), everyone else listed below.
function podiumHtml(players) {
  if (!players.length) return '<p class="mute">Никто не играл</p>';
  const place = [2, 1, 3];
  const stand = n => { const p = players[n - 1]; return p ? `<div class="pod p${n} ${p.me ? 'me' : ''}"><div class="pname">${esc(p.name)}</div><div class="pscore">${fmt(p.score)}</div><div class="block">${n}</div></div>` : '<div class="pod empty"></div>'; };
  return `<div class="podium">${place.map(stand).join('')}</div>` +
    (players.length > 3 ? `<div class="lb" style="margin-top:18px">${players.slice(3).map((p, i) => lbRow(p, i + 4)).join('')}</div>` : '');
}

function boardHtml(mel, clickable) {
  const n = Math.max(...mel.categories.map(c => c.cells.length), 1);
  return `<div class="board">` + mel.categories.map((c, ci) =>
    `<div class="cat" style="--n:${n}"><div class="cname">${esc(c.name)}</div>` +
    c.cells.map((x, ri) => {
      const cur = mel.cur && mel.cur.c === ci && mel.cur.r === ri;
      const can = clickable && !x.used && mel.phase === 'board';
      return `<button class="cell ${x.used ? 'used' : ''} ${cur ? 'cur' : ''}" ${can ? `data-pick="${ci},${ri}"` : 'disabled'} ${x.used ? 'aria-hidden="true"' : ''}>${x.points}</button>`;
    }).join('') + `</div>`).join('') + `</div>`;
}

// Host hint + phone-a-friend countdown, shown on every screen during a Millionaire question.
function lifelinesHtml(m, at) {
  let h = '';
  if (m.hint) h += `<div class="life"><div class="small mute">Подсказка ведущего</div><div class="txt">${esc(m.hint)}</div></div>`;
  if (m.callLeft > 0) h += `<div class="life row"><div class="grow txt">Звонок другу${m.callWho ? ': ' + esc(m.callWho) : ''}</div>
    <div class="num" style="font-size:44px" data-until="${at + m.callLeft}">${Math.ceil(m.callLeft / 1000)}</div></div>`;
  return h;
}

// ---------- wheel ----------
// Sector i is centred i*360/n degrees clockwise from the top; the arrow's rotation comes from the server.
function wheelSvg(w, at) {
  const n = w.n, step = 360 / n, pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2); };
  const showCur = !['ready', 'spin'].includes(w.phase) && w.idx != null, es = Math.min(1, 9 / n + .25);
  let h = `<svg class="wheel" viewBox="-104 -104 208 208" role="img" aria-label="Волчок с конвертами"><circle r="103" fill="#fff"/>`;
  for (let i = 0; i < n; i++) {
    const c = i * step, used = w.usedList[i], cur = showCur && i === w.idx;
    const fill = cur ? 'var(--yellow)' : used ? '#0a7540' : i % 2 ? '#cfe6da' : '#fff';
    h += n === 1 ? `<circle r="100" fill="${fill}"/>` : `<path d="M0 0L${pt(c - step / 2, 100)}A100 100 0 ${step > 180 ? 1 : 0} 1 ${pt(c + step / 2, 100)}z" fill="${fill}"/>`;
    if (!used || cur) h += `<g transform="rotate(${c}) translate(0 -76) scale(${es.toFixed(2)})"><path d="M-17 -11h34v22h-34z" fill="#fff" stroke="#15181d" stroke-width="1.6"/><path d="M-17 -11L0 3 17 -11" fill="none" stroke="#15181d" stroke-width="1.6"/><g transform="translate(0 25)"><text font-size="17">${i + 1}</text></g></g>`;
  }
  const spin = w.phase === 'spin';
  h += `<g class="arrow" data-from="${w.spinFrom}" data-to="${w.angle}" data-start="${spin ? at - w.spinElapsed : 0}" data-dur="${w.spinMs || 1}" data-n="${n}" transform="rotate(${spin ? w.spinFrom : w.angle})">
    <path d="M-4.5 28L-3.5 -24H-12L0 -42 12 -24H3.5L4.5 28z" fill="#d3202b"/></g><circle r="13" fill="#15181d"/><circle r="4" fill="#fff"/></svg>`;
  return h;
}
let lastSector = null;
(function spinLoop() {
  document.querySelectorAll('.arrow').forEach(g => {
    const d = g.dataset, start = +d.start; if (!start) return;
    const k = Math.min(1, Math.max(0, (Date.now() - start) / +d.dur)), a = +d.from + (+d.to - +d.from) * (1 - (1 - k) ** 3.2);
    g.setAttribute('transform', `rotate(${a.toFixed(2)})`);
    const s = Math.floor(a / (360 / +d.n) + .5);
    if (k < 1 && lastSector !== null && s !== lastSector && window.Snd) Snd.play('tick');
    lastSector = s;
  });
  requestAnimationFrame(spinLoop);
})();

const versusHtml = w => `<div class="versus"><div>Знатоки<br><b>${w.experts}</b></div><div class="small mute center">до ${w.goal}</div><div>Зрители<br><b>${w.viewers}</b></div></div>`;
const clockHtml = (w, at) => `<div class="clock" data-until="${at + w.thinkLeft}" data-hot="10">${Math.ceil(w.thinkLeft / 1000)}</div>`;
const blackBox = () => `<svg class="blackbox" viewBox="0 0 170 120" role="img" aria-label="Чёрный ящик"><path d="M10 34L42 8h118l-24 26z" fill="#3a3f47"/><path d="M136 34l24-26v72l-24 32z" fill="#000"/><path d="M10 34h126v78H10z" fill="#15181d"/><path d="M62 62h22v14H62z" fill="#8b929c"/></svg>`;

setInterval(() => document.querySelectorAll('[data-until]').forEach(el => {
  const s = Math.max(0, Math.ceil((+el.dataset.until - Date.now()) / 1000)), hot = +el.dataset.hot || 0;
  if (hot && s <= hot && s > 0 && !el.classList.contains('hot')) {
    el.classList.add('hot');
    if (el.dataset.until !== window.beeped && s === hot && window.Snd) Snd.play('beep');
    window.beeped = el.dataset.until;
  } else if (hot && s > hot) el.classList.remove('hot');
  el.textContent = s || (hot ? '0' : 'Время!');
}), 200);

function toast(t) {
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t;
  document.body.appendChild(d); setTimeout(() => d.remove(), 3200);
}
