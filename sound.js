// All sounds are synthesised here (own compositions, no recordings). A host can replace any slot with a
// file from their device: it is kept in this browser only and never uploaded.
const Snd = (() => {
  let ctx = null, out = null, noiseBuf = null, live = [], el = null, on = false;
  const custom = {};   // slot -> object URL
  const SLOTS = { spin: 'Волчок крутится', gong: 'Гонг', box: 'Чёрный ящик', pause: 'Музыкальная пауза', win: 'Верный ответ', lose: 'Неверный ответ' };

  function unlock() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        out = ctx.createGain(); out.gain.value = .8;
        const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch {}
  }
  const hz = n => 440 * 2 ** ((n - 69) / 12); // midi note
  function env(t, a, d, v) { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(out); return g; }
  function tone(f, t, d, v = .2, type = 'sine', a = .008, to) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    o.connect(env(t, a, d, v)); o.start(t); o.stop(t + a + d + .05); live.push(o); o.onended = () => { live = live.filter(x => x !== o); };
  }
  function brass(n, t, d, v = .16) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = hz(n);
    f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + .06); f.frequency.linearRampToValueAtTime(1100, t + d);
    o.connect(f); f.connect(env(t, .03, d, v)); o.start(t); o.stop(t + d + .1); live.push(o); o.onended = () => { live = live.filter(x => x !== o); };
  }
  function noise(t, d, v, freq, type = 'bandpass') {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    s.connect(f); f.connect(env(t, .002, d, v)); s.start(t, Math.random() * .5); s.stop(t + d + .05); live.push(s); s.onended = () => { live = live.filter(x => x !== s); };
  }
  const drum = (t, v = .7) => { tone(120, t, .32, v, 'sine', .003, 45); noise(t, .06, v * .35, 900); };

  const synth = {
    gong(t) { // inharmonic partials with a slow shimmer: a struck bronze plate
      [[1, .5, 5], [1.48, .3, 4.2], [2.09, .26, 3.6], [2.56, .2, 2.8], [3.4, .14, 2], [4.26, .09, 1.4], [5.9, .05, .8]]
        .forEach(([r, v, d]) => { tone(98 * r, t, d, v * .6, 'sine', .012); tone(98 * r * 1.006, t, d * .9, v * .35, 'sine', .03); });
      noise(t, .25, .18, 1800); tone(70, t, .5, .5, 'sine', .004, 50);
    },
    tick(t) { noise(t, .025, .35, 2600); },
    beep(t) { [0, .22, .44].forEach(x => tone(1320, t + x, .1, .14, 'triangle')); },
    buzz(t) { tone(880, t, .11, .13, 'square'); tone(1175, t + .12, .2, .13, 'square'); },
    reveal(t) { [60, 64, 67, 72].forEach((n, i) => tone(hz(n), t + i * .09, .5, .16, 'triangle')); },
    spin(t) { // seven seconds: a scurrying minor figure that slows with the arrow
      const riff = [57, 60, 64, 60, 59, 62, 65, 62, 57, 64, 69, 64, 56, 59, 64, 62]; let x = 0, i = 0, step = .125;
      while (x < 6.6) {
        tone(hz(riff[i % 16] + 12), t + x, step * 1.2, .1, 'triangle');
        if (i % 4 === 0) tone(hz(riff[i % 16] - 12), t + x, step * 3, .2, 'triangle');
        if (i % 2 === 1) noise(t + x, .03, .07, 6000, 'highpass');
        x += step; i++; if (x > 3.5) step *= 1.045;
      }
    },
    box(t) { // drum march under a low, rising line
      for (let b = 0; b < 16; b++) { const x = t + b * .42; drum(x, b % 4 ? .35 : .75); if (b % 4 === 3) { noise(x + .14, .05, .2, 1700); noise(x + .28, .05, .24, 1700); } else noise(x + .21, .04, .12, 1700); }
      [38, 38, 41, 40, 38, 43, 44, 45].forEach((n, i) => { brass(n, t + i * .84, .74, .15); brass(n + 7, t + i * .84, .74, .07); });
      tone(hz(74), t + 6.72, 1.6, .12, 'triangle'); drum(t + 6.72, .9);
    },
    drum(t) { for (let i = 0; i < 44; i++) noise(t + i * .055, .05, .06 + i * .005, 1500); drum(t + 2.45, .9); noise(t + 2.45, .9, .22, 5000, 'highpass'); },
    pause(t) { // a slow waltz, about 23 seconds
      const bars = [[45, 57, 60, 64], [50, 57, 62, 65], [43, 59, 62, 67], [48, 60, 64, 67], [41, 57, 60, 65], [50, 57, 62, 65], [40, 56, 59, 64], [45, 57, 60, 64]];
      const mel = [76, 74, 72, 77, 76, 74, 79, 77, 74, 76, 0, 72, 81, 79, 77, 74, 77, 81, 80, 76, 71, 69, 0, 0];
      for (let r = 0; r < 2; r++) bars.forEach((b, i) => { const x = t + (r * 8 + i) * 1.44;
        tone(hz(b[0]), x, 1.2, .2, 'triangle', .01);
        [1, 2].forEach(k => b.slice(1).forEach(n => tone(hz(n), x + k * .48, .4, .05, 'triangle', .01)));
        for (let k = 0; k < 3; k++) { const n = mel[i * 3 + k]; if (n) { tone(hz(n + (r && i > 3 ? 12 : 0)), x + k * .48, .62, .13, 'sine', .03); tone(hz(n) * 2, x + k * .48, .3, .025, 'sine', .02); } } });
    },
    win(t) { [[60, 0, .16], [65, .18, .16], [69, .36, .16], [72, .54, .5], [69, 1.06, .16], [72, 1.24, 1.1]].forEach(([n, x, d]) => { brass(n, t + x, d); brass(n - 5, t + x, d, .08); }); drum(t + .54); drum(t + 1.24, .9); noise(t + 1.24, .9, .16, 5000, 'highpass'); },
    lose(t) { [[55, 0, .45], [54, .5, .45], [53, 1, .45], [48, 1.5, 1.3]].forEach(([n, x, d]) => { brass(n, t + x, d, .15); brass(n - 12, t + x, d, .12); }); drum(t + 1.5, .8); },
  };

  function stop() {
    live.forEach(o => { try { o.stop(); } catch {} }); live = [];
    if (el) { el.pause(); el = null; }
  }
  function play(name) {
    if (!on || !(name in synth)) return;
    if (name in SLOTS) stop(); // main cues replace each other, ticks and beeps lie on top
    if (custom[name]) { el = new Audio(custom[name]); el.play().catch(() => {}); return; }
    unlock(); if (!ctx || ctx.state !== 'running' && ctx.state !== 'suspended') return;
    try { synth[name](ctx.currentTime + .03); } catch (e) { console.error(e); }
  }

  // ---- own files, kept in this browser (IndexedDB) ----
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('party-sounds', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('f', mode), r = fn(t.objectStore('f')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = () => no(t.error); }); };
  async function load() { for (const s in SLOTS) try { const b = await tx('readonly', o => o.get(s)); if (b) custom[s] = URL.createObjectURL(b); } catch { return; } }
  async function setFile(slot, file) {
    if (custom[slot]) { URL.revokeObjectURL(custom[slot]); delete custom[slot]; }
    if (file) custom[slot] = URL.createObjectURL(file);
    try { await tx('readwrite', o => file ? o.put(file, slot) : o.delete(slot)); } catch { return false; }
    return true;
  }
  load();

  return { SLOTS, play, stop, unlock, setFile, has: s => !!custom[s], get on() { return on; }, set on(v) { on = v; if (v) unlock(); else stop(); } };
})();

window.Snd = Snd;

// Turns changes of the wheel game's state into sounds. The first state after opening a page is silent.
let wheelPrev = null;
function wheelSounds(w) {
  const key = w ? [w.phase, w.idx, w.experts + w.viewers, w.phase === 'spin' ? w.angle : '', w.phase === 'think' ? w.extra : ''].join('|') : '';
  if (wheelPrev !== null && key !== wheelPrev && w) {
    if (w.phase === 'spin') Snd.play('spin');
    else if (w.phase === 'envelope') w.box ? Snd.play('box') : Snd.play('reveal');
    else if (w.phase === 'question') Snd.stop();
    else if (w.phase === 'think' || w.phase === 'answer') Snd.play('gong');
    else if (w.phase === 'result') Snd.play(w.lastOk ? 'win' : 'lose');
    else if (w.phase === 'over') Snd.play(w.experts >= w.viewers ? 'win' : 'lose');
  } else if (!w && wheelPrev) Snd.stop();
  wheelPrev = key;
}
