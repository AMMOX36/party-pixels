// Party Pixels disco: an original 80s filmi-disco loop made live with Web Audio.
// Wires any element with data-disco as an on/off button and remembers the choice.
(() => {
  const BPM = 118, STEP = 60 / BPM / 4;              // sixteenth notes
  const ROOT = 146.83;                               // D3
  const hz = semi => ROOT * Math.pow(2, semi / 12);
  // D minor-ish phrygian flavour: D, Eb, F#, G, A, Bb, C
  const BASS = [0,0,12,0, 0,12,0,10, 5,5,17,5, 7,7,19,6];     // 16 steps, per bar root moves below
  const BARS = [0, 0, -2, -4];                                  // D, D, C, Bb
  const LEAD = [24,null,27,null, 30,null,31,30, 27,null,24,null, 22,24,null,null,
                24,null,27,null, 30,31,34,null, 31,30,27,null, 24,null,null,null];
  let ctx = null, master = null, timer = null, step = 0, next = 0, on = false;

  function voice(type, f, t, dur, vol, dest, bend) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (bend) o.frequency.exponentialRampToValueAtTime(f * bend, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, hp) {
    const len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    s.connect(f).connect(g).connect(master); s.start(t);
  }
  function play(i, t) {
    const s16 = i % 16, bar = Math.floor(i / 16) % 4, shift = BARS[bar];
    if (s16 % 4 === 0) voice('sine', 120, t, 0.25, 0.9, null, 0.35);                 // kick
    if (s16 % 4 === 2) noise(t, 0.08, 0.18, 7000);                                   // open-ish hat
    if (s16 === 4 || s16 === 12) { noise(t, 0.16, 0.35, 1500); voice('triangle', 220, t, 0.1, 0.25, null, 0.6); } // clap
    if (s16 === 3 || s16 === 7 || s16 === 14) voice('sine', 520, t, 0.12, 0.25, null, 0.7);   // tabla-style tap
    if (s16 === 10) voice('sine', 330, t, 0.18, 0.22, null, 1.5);                           // rising "dha"
    voice('sawtooth', hz(BASS[s16] + shift - 12), t, STEP * 0.9, 0.22, filt);               // octave disco bass
    const n = LEAD[i % 32];
    if (n !== null && Math.floor(i / 32) % 2 === 1) voice('square', hz(n + shift), t, STEP * 1.8, 0.07, delay); // synth lead, every other phrase
    if (s16 === 0) for (const c of [12, 15, 19]) voice('sawtooth', hz(c + shift), t, STEP * 7, 0.04, delay);   // string pad stab
  }
  let filt, delay;
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
    filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900; filt.Q.value = 6; filt.connect(master);
    delay = ctx.createGain(); delay.connect(master);
    const dl = ctx.createDelay(); dl.delayTime.value = STEP * 3; const fb = ctx.createGain(); fb.gain.value = 0.35;
    delay.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(master);
  }
  function tick() {
    while (next < ctx.currentTime + 0.12) { play(step++, next); next += STEP; }
  }
  function start() {
    try { if (!ctx) build(); ctx.resume(); } catch (e) { return false; }
    next = ctx.currentTime + 0.05; step = 0; timer = setInterval(tick, 25); on = true; return true;
  }
  function stop() { clearInterval(timer); timer = null; on = false; if (ctx) ctx.suspend(); }
  function sync() {
    document.querySelectorAll('[data-disco]').forEach(b => { b.setAttribute('aria-pressed', on); b.textContent = on ? '♫ Sound on' : '♪ Sound off'; });
  }
  window.Disco = {
    toggle() { if (on) stop(); else start(); try { localStorage.setItem('arcade.music', on ? '1' : '0'); } catch (e) {} sync(); },
    sfx(kind) {
      if (!ctx || !on) return; const t = ctx.currentTime;
      if (kind === 'win') [0, 4, 7, 12].forEach((s, i) => voice('square', hz(s + 24), t + i * 0.09, 0.25, 0.12));
      if (kind === 'level') [0, 7, 12, 16, 19, 24].forEach((s, i) => voice('square', hz(s + 24), t + i * 0.07, 0.3, 0.1));
      if (kind === 'shot') noise(t, 0.05, 0.12, 2500);
      if (kind === 'pop') voice('triangle', hz(31), t, 0.08, 0.15, null, 1.4);
      if (kind === 'claim') { voice('square', hz(28), t, 0.12, 0.12); voice('square', hz(35), t + 0.08, 0.2, 0.12); }
      if (kind === 'star') [0, 5, 9, 12].forEach((s, i) => voice('triangle', hz(s + 31), t + i * 0.05, 0.18, 0.16));
      if (kind === 'hit') { noise(t, 0.12, 0.3, 300); voice('sawtooth', 110, t, 0.15, 0.2, null, 0.5); }
      if (kind === 'kill') { voice('square', hz(24), t, 0.1, 0.14); voice('square', hz(31), t + 0.1, 0.25, 0.14); }
      if (kind === 'count') voice('sine', 660, t, 0.12, 0.25);
      if (kind === 'action') { voice('sine', 990, t, 0.3, 0.3); noise(t, 0.2, 0.2, 4000); }
    }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-disco]'); if (b) window.Disco.toggle(); });
  // Browsers only allow sound after a click, so a saved "on" starts at the first click anywhere.
  let wants = false; try { wants = localStorage.getItem('arcade.music') === '1'; } catch (e) {}
  if (wants) addEventListener('pointerdown', function once(e) { removeEventListener('pointerdown', once); if (!on && !e.target.closest('[data-disco]')) { start(); sync(); } });
  addEventListener('DOMContentLoaded', sync); sync();
})();
