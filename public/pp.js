// Party Pixels shared layer: player profile (XP, levels, filmi titles), daily challenges,
// day streaks, toasts, share links and the result poster. Everything stays in this browser.
(() => {
  const css = `
.adslot{margin:28px auto 0;max-width:970px}.adslot:empty{display:none}.adslot small{display:block;color:#f0c9b4;font:12px Poppins,sans-serif;text-align:center;margin-bottom:4px}
.pp-toasts{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);display:grid;gap:8px;z-index:60;width:min(540px,calc(100% - 32px));pointer-events:none}
.pp-toast{background:#1a0414;border:2px solid #ffd34d;box-shadow:4px 4px 0 #ff2e88;color:#fff1d6;border-radius:14px;padding:10px 16px;font:500 15px/1.4 Poppins,system-ui,sans-serif;animation:ppIn .3s ease-out;transition:opacity .5s,transform .5s}
.pp-toast b{font-family:"Yatra One",serif;font-weight:400;color:#ffd34d;font-size:19px;margin-right:6px}
.pp-toast.big{border-color:#19c3b0;box-shadow:4px 4px 0 #19c3b0}
.pp-toast.out{opacity:0;transform:translateY(10px)}
@keyframes ppIn{from{opacity:0;transform:translateY(16px)}}
[data-pp-chip]{cursor:pointer;background:#1a0414;color:#ffd34d;border:2px solid #ffd34d;border-radius:999px;padding:0 14px;min-height:40px;font:700 14px Poppins,system-ui,sans-serif;box-shadow:none;white-space:nowrap}
.pp-panel{border:0;padding:0;background:transparent;width:min(560px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto}
.pp-panel::backdrop{background:rgba(10,0,8,.78)}
.pp-card{position:relative;background:#350d2b;border:3px solid #ffd34d;box-shadow:8px 8px 0 #ff2e88;border-radius:18px;padding:22px;color:#fff1d6;font:15px/1.5 Poppins,system-ui,sans-serif;margin:0 8px 8px 0}
.pp-card h2{font:400 46px/1.05 "Yatra One",serif;color:#ffd34d;margin:0;text-shadow:3px 3px 0 #ff2e88;overflow-wrap:anywhere}
.pp-card h3{font:400 22px "Yatra One",serif;color:#ffd34d;margin:18px 0 8px}
.pp-title{font-weight:700;color:#19c3b0;margin:6px 0 8px}
.pp-bar{height:10px;background:#000;border-radius:5px;overflow:hidden;margin-bottom:4px}.pp-bar i{display:block;height:100%;background:linear-gradient(90deg,#ff2e88,#ffd34d)}
.pp-small{font-size:13px;color:#f0c9b4}
.pp-x{position:absolute;top:10px;right:10px;min-height:44px;width:44px;padding:0;border-radius:50%;background:#4a1340;color:#fff1d6;box-shadow:none;font-size:26px;border:0;cursor:pointer}
.pp-ch{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.pp-ch li{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:10px;align-items:center;background:#22081c;border:2px solid #7a2566;border-radius:12px;padding:8px 12px;color:#fff1d6;font-size:15px}
.pp-ch li b{display:block;font-size:12px;color:#ff8a1f}
.pp-ch li.done{border-color:#19c3b0}
.pp-tick{width:28px;height:28px;border-radius:50%;border:2px solid #7a2566;display:grid;place-items:center;color:#19c3b0;font-weight:700}
.pp-ch li.done .pp-tick{border-color:#19c3b0;background:#063a35}
.pp-xp{font-weight:700;color:#ffd34d;font-size:13px;white-space:nowrap}
.pp-tab{width:100%;border-collapse:collapse;font-size:14px}.pp-tab th,.pp-tab td{text-align:left;padding:6px 4px;border-bottom:1px solid #7a2566}.pp-tab th{color:#f0c9b4;font-weight:500}
.pp-ladder{display:flex;flex-wrap:wrap;gap:6px}.pp-ladder span{font-size:12px;padding:3px 10px;border-radius:99px;background:#22081c;border:1px solid #7a2566;color:#f0c9b4}.pp-ladder span.on{background:#ffd34d;color:#3a0a2a;border-color:#ffd34d;font-weight:700}
a.pp-btn{display:inline-grid;place-items:center;min-height:44px;padding:0 18px;border-radius:999px;font:700 15px Poppins,system-ui,sans-serif;text-decoration:none;color:#fff;background:#1f9d55;box-shadow:0 4px 0 #0d5c30}
a.pp-btn.x{background:#111;box-shadow:0 4px 0 #444}
@media(prefers-reduced-motion:reduce){.pp-toast{animation:none;transition:none}}`;
  const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).appendChild(st);

  const KEY = 'pp.profile.v1';
  const TITLES = [[1, 'Junior Artiste'], [3, 'Side Hero'], [5, 'Lead Hero'], [8, 'Superstar'], [12, 'Megastar'], [16, 'Legend of the Screen']];
  const GAME_NAMES = { paint: 'Paint Rush', boxes: 'Box Claim', breach: 'Breach Line' };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = () => dayStr(new Date());
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); };

  let P;
  try { P = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { P = {}; }
  P = Object.assign({ xp: 0, games: 0, wins: 0, by: {}, streak: 0, lastDay: null, done: {} }, P);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
  const need = l => 50 * (l - 1) * l;                       // total XP to reach level l: 2→100, 3→300, 4→600, 5→1000
  const levelOf = xp => { let l = 1; while (xp >= need(l + 1)) l++; return l; };
  const titleOf = l => TITLES.filter(t => l >= t[0]).pop()[1];
  const nick = () => { try { return localStorage.getItem('arcade.nick') || 'Player'; } catch (e) { return 'Player'; } };

  /* ---------- daily challenges: one per game, the same for everyone on a given day ---------- */
  function rng(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
  const POOL = {
    paint: [r => { const n = 60 + Math.floor(r() * 6) * 10; return { stat: 'tiles', goal: n, text: `Paint ${n} tiles in one Paint Rush round` }; },
            r => ({ stat: 'won', goal: 1, text: 'Win a round of Paint Rush' }),
            r => { const n = 2 + Math.floor(r() * 2); return { stat: 'stars', goal: n, text: `Grab ${n} stars in one Paint Rush round` }; }],
    boxes: [r => ({ stat: 'won', goal: 1, text: 'Win a game of Box Claim' }),
            r => { const n = 8 + Math.floor(r() * 5); return { stat: 'boxes', goal: n, text: `Claim ${n} boxes in one Box Claim game` }; }],
    breach: [r => { const n = 3 + Math.floor(r() * 4); return { stat: 'kills', goal: n, text: `Get ${n} takedowns in one Breach Line match` }; },
             r => ({ stat: 'won', goal: 1, text: 'Win a Breach Line match' }),
             r => ({ stat: 'plants', goal: 1, text: 'Plant the charge in Breach Line' })]
  };
  function challenges(day = today()) {
    const r = rng('pp' + day);
    return Object.keys(POOL).map(game => { const list = POOL[game]; const c = list[Math.floor(r() * list.length)](r); return { ...c, game, id: day + ':' + game }; });
  }

  /* ---------- toasts ---------- */
  let box;
  function toast(html, big) {
    if (!box) {
      box = document.createElement('div'); box.className = 'pp-toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    const t = document.createElement('div'); t.className = 'pp-toast' + (big ? ' big' : ''); t.innerHTML = html; box.appendChild(t);
    setTimeout(() => t.classList.add('out'), big ? 3800 : 2800);
    setTimeout(() => t.remove(), big ? 4400 : 3400);
  }

  /* ---------- results ---------- */
  function report(game, won, stats = {}) {
    const before = levelOf(P.xp);
    const g = P.by[game] = Object.assign({ games: 0, wins: 0, best: 0 }, P.by[game]);
    g.games++; P.games++; if (won) { g.wins++; P.wins++; }
    const score = game === 'paint' ? stats.tiles : game === 'boxes' ? stats.boxes : stats.kills;
    if (typeof score === 'number' && score > g.best) g.best = score;
    let xp = 20 + (won ? 50 : 0) + Math.min(40, Math.round(game === 'paint' ? (stats.tiles || 0) / 5 : game === 'boxes' ? (stats.boxes || 0) * 3 : (stats.kills || 0) * 8));
    const lines = [`+${xp} XP`];
    const d = today();
    if (P.lastDay !== d) {
      P.streak = P.lastDay === yesterday() ? P.streak + 1 : 1; P.lastDay = d;
      xp += 30; lines.push(P.streak > 1 ? `Day ${P.streak} streak +30` : 'First game today +30');
    }
    const done = [];
    for (const c of challenges(d)) {
      if (c.game !== game || P.done[c.id]) continue;
      const v = c.stat === 'won' ? (won ? 1 : 0) : (stats[c.stat] || 0);
      if (v >= c.goal) { P.done[c.id] = 1; xp += 100; done.push(c); }
    }
    for (const k of Object.keys(P.done)) if (k.slice(0, 10) < yesterday()) delete P.done[k];   // keep the store small
    P.xp += xp; save();
    toast(`<b>${won ? 'Superhit!' : 'Good show!'}</b> ${lines.join(' · ')}`);
    done.forEach((c, i) => setTimeout(() => { toast(`<b>Challenge complete</b> ${esc(c.text)} · +100 XP`, true); window.Disco && Disco.sfx('level'); }, 700 + i * 600));
    const after = levelOf(P.xp);
    if (after > before) setTimeout(() => { toast(`<b>Level ${after}!</b> You are now a ${titleOf(after)}`, true); window.Disco && Disco.sfx('level'); }, 900 + done.length * 600);
    refresh();
    return { xp, level: after, title: titleOf(after), levelUp: after > before, done };
  }

  /* ---------- profile chip, panel and challenge list ---------- */
  function chipText() { const l = levelOf(P.xp); return `Lvl ${l} · ${titleOf(l)}` + (P.streak > 1 && P.lastDay >= yesterday() ? ` · ${P.streak} day streak` : ''); }
  function refresh() {
    document.querySelectorAll('[data-pp-chip]').forEach(el => { el.textContent = chipText(); });
    document.querySelectorAll('[data-pp-challenges]').forEach(renderChallenges);
  }
  function renderChallenges(el) {
    const list = challenges();
    el.innerHTML = list.map(c => {
      const ok = !!P.done[c.id];
      return `<li class="${ok ? 'done' : ''}"><span class="pp-tick" aria-hidden="true">${ok ? '✓' : ''}</span><span><b>${esc(GAME_NAMES[c.game])}</b>${esc(c.text)}</span><span class="pp-xp">${ok ? 'Done' : '+100 XP'}</span></li>`;
    }).join('');
  }
  function openPanel() {
    let dlg = document.getElementById('pp-panel');
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'pp-panel'; dlg.className = 'pp-panel'; document.body.appendChild(dlg); dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); }); }
    const l = levelOf(P.xp), lo = need(l), hi = need(l + 1);
    const stat = k => { const g = P.by[k] || { games: 0, wins: 0, best: 0 }; return `<tr><td>${GAME_NAMES[k]}</td><td>${g.games}</td><td>${g.wins}</td><td>${g.best}</td></tr>`; };
    dlg.innerHTML = `<div class="pp-card">
      <button class="pp-x" data-close aria-label="Close">×</button>
      <div class="pp-small">Starring</div><h2>${esc(nick())}</h2>
      <div class="pp-title">Level ${l} · ${titleOf(l)}</div>
      <div class="pp-bar"><i style="width:${Math.round(100 * (P.xp - lo) / (hi - lo))}%"></i></div>
      <div class="pp-small">${P.xp - lo} / ${hi - lo} XP to level ${l + 1}${P.streak ? ` · ${P.streak} day streak` : ''}</div>
      <h3>Today's challenges</h3><ul class="pp-ch" data-pp-challenges></ul>
      <h3>Your record</h3>
      <table class="pp-tab"><thead><tr><th>Game</th><th>Played</th><th>Won</th><th>Best</th></tr></thead><tbody>${stat('paint')}${stat('boxes')}${stat('breach')}</tbody></table>
      <div class="pp-small">Best = most tiles, boxes or takedowns in one game. Your progress is saved in this browser.</div>
      <h3>Titles</h3><div class="pp-ladder">${TITLES.map(t => `<span class="${l >= t[0] ? 'on' : ''}">Lvl ${t[0]} ${t[1]}</span>`).join('')}</div>
    </div>`;
    renderChallenges(dlg.querySelector('[data-pp-challenges]'));
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-pp-chip]')) openPanel(); });

  /* ---------- sharing ---------- */
  const SITE = location.origin;
  const links = (text, url) => ({
    wa: 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url),
    x: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url)
  });
  async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; } }

  async function poster(o) {
    try { await Promise.all([document.fonts.load('120px "Yatra One"'), document.fonts.load('700 40px Poppins')]); } catch (e) {}
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#2a0822'; x.fillRect(0, 0, W, H);
    x.save(); x.translate(W / 2, H * 0.46);
    for (let i = 0; i < 36; i++) { x.rotate(Math.PI / 18); x.fillStyle = i % 2 ? '#4a0d38' : '#360a2b'; x.beginPath(); x.moveTo(0, 0); x.lineTo(1400, -120); x.lineTo(1400, 120); x.fill(); }
    x.restore();
    const g = x.createRadialGradient(W / 2, H * .46, 50, W / 2, H * .46, 700); g.addColorStop(0, 'rgba(255,138,31,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#ffd34d'; x.lineWidth = 14; x.strokeRect(30, 30, W - 60, H - 60); x.strokeStyle = '#ff2e88'; x.lineWidth = 6; x.strokeRect(54, 54, W - 108, H - 108);
    for (let i = 0; i < 26; i++) for (const [bx, by] of [[80 + i * 35.5, 42], [80 + i * 35.5, H - 42]]) { x.fillStyle = '#fff6c4'; x.beginPath(); x.arc(bx, by, 5, 0, 7); x.fill(); }
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const shadowText = (t, y, size, col, sh) => { x.font = `${size}px "Yatra One", serif`; let s = size; while (x.measureText(t).width > W - 160 && s > 30) { s -= 4; x.font = `${s}px "Yatra One", serif`; } x.fillStyle = '#000'; x.fillText(t, W / 2 + 10, y + 10); x.fillStyle = sh; x.fillText(t, W / 2 + 5, y + 5); x.fillStyle = col; x.fillText(t, W / 2, y); };
    x.font = '700 34px Poppins, sans-serif'; x.fillStyle = '#ff8a1f'; x.fillText('PARTY PIXELS PRESENTS', W / 2, 170);
    x.font = '500 34px Poppins, sans-serif'; x.fillStyle = '#f0c9b4'; x.fillText('starring', W / 2, 260);
    shadowText(o.name, 400, 150, '#ffd34d', '#ff2e88');
    x.font = '500 34px Poppins, sans-serif'; x.fillStyle = '#f0c9b4'; x.fillText('in', W / 2, 480);
    shadowText(o.game, 600, 120, '#fff1d6', '#19c3b0');
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(120, 680, W - 240, 220);
    x.strokeStyle = '#ffd34d'; x.lineWidth = 4; x.strokeRect(120, 680, W - 240, 220);
    shadowText(o.headline, 790, 84, '#ffd34d', '#ff2e88');
    x.font = '700 40px Poppins, sans-serif'; x.fillStyle = '#fff1d6'; x.fillText(o.sub || '', W / 2, 860);
    if (o.title) { x.font = '700 36px Poppins, sans-serif'; x.fillStyle = '#19c3b0'; x.fillText(o.title, W / 2, 990); }
    x.font = '700 44px Poppins, sans-serif'; x.fillStyle = '#ff2e88'; x.fillText('Now it\'s your turn.', W / 2, 1110);
    x.font = '500 36px Poppins, sans-serif'; x.fillStyle = '#fff1d6'; x.fillText('Play free: ' + SITE.replace(/^https?:\/\//, ''), W / 2, 1180);
    return new Promise(res => c.toBlob(res, 'image/png'));
  }
  async function sharePoster(o) {
    const blob = await poster(o); if (!blob) return;
    const text = `${o.name} in ${o.game}: ${o.headline}${o.sub ? ' (' + o.sub + ')' : ''}. Beat that on Party Pixels!`;
    const file = new File([blob], 'party-pixels-result.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, url: o.url || SITE }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'party-pixels-result.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    const ok = await copy(text + ' ' + (o.url || SITE));
    toast(`<b>Poster saved</b> ${ok ? 'and the brag text is copied. Post it anywhere!' : 'Post it anywhere!'}`);
  }

  /* ---------- live player counts and quick play (needs the game server) ---------- */
  async function stats() { try { const r = await fetch('/api/stats', { cache: 'no-store' }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }
  async function quick(game) { try { const r = await fetch('/api/quick?game=' + game, { cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (/^pub[0-9]{1,4}$/.test(j.room)) return j.room; } } catch (e) {} return 'pub1'; }

  /* ---------- ad slots: filled only when the server is configured with an AdSense unit ---------- */
  function fillAds() {
    const client = document.querySelector('meta[name="pp-ad-client"]'), slot = document.querySelector('meta[name="pp-ad-slot"]');
    if (!client || !slot) return;
    document.querySelectorAll('[data-ad]:empty').forEach(el => {
      el.innerHTML = '<small>Advertisement</small>';
      const ins = document.createElement('ins'); ins.className = 'adsbygoogle'; ins.style.display = 'block';
      ins.setAttribute('data-ad-client', client.content); ins.setAttribute('data-ad-slot', slot.content);
      ins.setAttribute('data-ad-format', 'auto'); ins.setAttribute('data-full-width-responsive', 'true');
      el.appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    });
  }
  addEventListener('DOMContentLoaded', fillAds);

  window.PP = { report, challenges, toast, refresh, openPanel, links, copy, sharePoster, stats, quick, level: () => levelOf(P.xp), title: () => titleOf(levelOf(P.xp)), nick };
  addEventListener('DOMContentLoaded', refresh); refresh();
})();
