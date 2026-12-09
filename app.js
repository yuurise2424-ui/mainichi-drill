/* =========================================================
   毎日ドリル — 画面と出題
   ========================================================= */
'use strict';
const VERSION = '1.6.1';

/* ---------------- 見た目 ---------------- */
const mqDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const th = window.THEMES[S.set.theme] || window.THEMES.blue;
  const dark = S.set.dark === 'dark' || (S.set.dark === 'system' && mqDark.matches);
  const sch = dark ? th.dark : th.light;
  const root = document.documentElement;
  for (const k in sch) root.style.setProperty('--md-' + k, sch[k]);
  root.dataset.dark = dark ? '1' : '0';
  $('#metaTheme').setAttribute('content', sch.surface);
}
mqDark.addEventListener?.('change', applyTheme);

const buzz = p => { if (S.set.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* なし */ } };
let snackTimer;
function snack(msg, action, fn) {
  const el = $('#snackbar');
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? ` <button class="btn text small" id="snackAct" style="float:right;margin:-6px -8px -6px 8px;color:var(--md-inverse-primary)">${esc(action)}</button>` : '');
  el.classList.add('show');
  if (action) $('#snackAct').onclick = () => { el.classList.remove('show'); fn && fn(); };
  clearTimeout(snackTimer); snackTimer = setTimeout(() => el.classList.remove('show'), action ? 6000 : 2800);
}
window.snack = snack;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(el, to, dur = 900, suffix = '') {
  if (!el) return;
  if (reduced()) { el.textContent = to + suffix; return; }
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(to * e) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.ripple'); if (!el || el.disabled) return;
  const r = el.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2;
  const w = document.createElement('span');
  w.className = 'ripple-wave';
  w.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
  el.appendChild(w); setTimeout(() => w.remove(), 700);
}, { passive: true });
// 発音ボタン（どの画面でも）
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) { e.stopPropagation(); window.mdSpeak?.(b.dataset.say); } }, true);

const modName = (mid, mode) => { const m = MD.mod(mid), md = MD.modeOf(mid, mode); return m ? m.name + (md && m.modes.length > 1 ? '・' + md.name : '') : mid; };
const toneOf = mid => MD.mod(mid)?.tone || 'sd';

/* ---------------- 戻る操作（Androidの戻るボタン対応） ---------------- */
const stack = [];
let skipPop = 0;
const popWaiters = [];
function pushLayer(id, close, onBack) { stack.push({ id, close, onBack }); history.pushState({ d: stack.length }, ''); }
function closeLayers(k = 1) {
  k = Math.min(k, stack.length); if (!k) return Promise.resolve();
  for (let i = 0; i < k; i++) stack.pop().close();
  skipPop++; history.go(-k);
  return new Promise(res => {
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    popWaiters.push(fin); setTimeout(fin, 700);
  });
}
addEventListener('popstate', () => {
  if (skipPop) { skipPop--; const w = popWaiters.shift(); w && w(); return; }
  const top = stack[stack.length - 1]; if (!top) return;
  if (top.onBack && top.onBack() === false) { history.pushState({ d: stack.length }, ''); return; }
  stack.pop(); top.close();
});
function openLayer(id) {
  const el = $('#' + id); el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
  document.body.classList.add('in-layer'); $('#navbar').classList.add('hide');
}
function hideLayer(id) {
  const el = $('#' + id); el.classList.remove('open'); el.setAttribute('aria-hidden', 'true');
  if (!$$('.layer.open').length) { document.body.classList.remove('in-layer'); $('#navbar').classList.remove('hide'); }
}

/* ---------------- タブ ---------------- */
let tab = 'home';
const RENDER = { home: () => renderHome(), study: () => renderStudy(), review: () => renderReview(), stats: () => renderStats(), settings: () => renderSettings() };
function go(t, instant) {
  if (t === tab && !instant) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
  tab = t;
  $$('.screen').forEach(s => s.classList.remove('active', 'enter'));
  const s = $('#' + t); s.classList.add('active'); if (!instant) { void s.offsetWidth; s.classList.add('enter'); }
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.go === t));
  scrollTo(0, 0);
  RENDER[t]();
  updateRevBadge();
}
const renderCurrentTab = () => { RENDER[tab](); updateRevBadge(); };
$('#navbar').addEventListener('click', e => { const b = e.target.closest('.nav-item'); if (b) { buzz(5); go(b.dataset.go); } });
let lastY = 0;
addEventListener('scroll', () => {
  const y = scrollY;
  $$('.screen.active .topbar').forEach(h => h.classList.toggle('scrolled', y > 4));
  const fab = $('#fabStart');
  if (tab === 'study') { if (y > lastY + 6) fab.classList.add('collapsed'); else if (y < lastY - 6) fab.classList.remove('collapsed'); }
  lastY = y;
}, { passive: true });

/* 同期の表示 */
function syncPillHTML() {
  if (!Sync.user) return `<span class="ms">cloud_off</span>未ログイン`;
  return ({
    syncing: `<span class="ms spin">sync</span>同期中`,
    ok: `<span class="ms">cloud_done</span>同期済み`,
    error: `<span class="ms">sync_problem</span>同期エラー`,
    offline: `<span class="ms">cloud_off</span>オフライン`,
  })[Sync.status] || `<span class="ms">cloud</span>`;
}
Sync.on(() => {
  const p = $('#syncPill'); if (p) { p.innerHTML = syncPillHTML(); p.dataset.st = Sync.user ? Sync.status : 'off'; }
  if (tab === 'settings' && !$('#settingsContent input:focus')) renderSettings();
});
document.addEventListener('md:synced', () => { applyTheme(); if (!$('.layer.open')) renderCurrentTab(); });
// パスワード再設定のメールから戻ってきたら、新しいパスワードを決める
function askNewPassword() {
  dialog({
    icon: 'key', title: '新しいパスワードを決める', raw: true,
    body: '<p>6文字以上で入れてください。</p><label class="tf"><span>新しいパスワード</span><input type="password" id="newPw" autocomplete="new-password"></label>',
    onBody: b => setTimeout(() => $('#newPw', b)?.focus(), 100),
    actions: [{ l: 'あとで' }, {
      l: '決定', primary: true, fn: async () => {
        const pw = $('#newPw')?.value || '';
        if (pw.length < 6) { snack('6文字以上にしてください'); return askNewPassword(); }
        try { await Sync.updatePassword(pw); snack('パスワードを変えました。ログインしています'); renderCurrentTab(); }
        catch (e) { snack('エラー：' + (e.message || e)); askNewPassword(); }
      },
    }],
  });
}
document.addEventListener('md:recovery', askNewPassword);
$('#syncPill').onclick = () => go('settings');
function renderLv() {
  const L = levelInfo();
  let el = $('#lvPill');
  if (!el) { el = document.createElement('span'); el.id = 'lvPill'; el.className = 'lv-pill'; $('#syncPill').after(el); el.onclick = () => go('stats'); }
  el.innerHTML = `<b>${L.lv}</b>Lv<span class="lv-bar"><i style="width:${Math.round(L.pct * 100)}%"></i></span>`;
  el.title = `次のレベルまで ${L.need - L.cur}pt`;
}

/* =========================================================
   ホーム
   ========================================================= */
function taskInfo(t) {
  const m = MD.mod(t.mod);
  const done = taskDone(t);
  let sub;
  if (done >= t.n) sub = `完了 ${Math.min(done, t.n)}/${t.n}${done > t.n ? `（+${done - t.n}）` : ''}`;
  else if (m.kind === 'srs') {
    const b = dailyBreakdownSRS(m, t.mode, t.n - done);
    sub = `${done ? `${done}/${t.n}・` : ''}${b.fresh ? `新しい ${b.fresh}` : ''}${b.review ? `${b.fresh ? '・' : ''}復習 ${b.review}` : ''}`;
  } else {
    const r = m.reviewCount(t.mode);
    sub = `${done ? `${done}/${t.n}・` : ''}自動で出題`;
  }
  return { m, done, sub, ok: done >= t.n };
}
function renderHome() {
  const h = new Date().getHours();
  $('#greet').textContent = (h < 5 ? 'こんばんは' : h < 11 ? 'おはようございます' : h < 18 ? 'こんにちは' : 'こんばんは') + `・${new Date().getMonth() + 1}月${new Date().getDate()}日（${WD[new Date().getDay()]}）`;
  const p = $('#syncPill'); p.innerHTML = syncPillHTML(); p.dataset.st = Sync.user ? Sync.status : 'off';
  renderLv();
  const tasks = activeTasks();
  const infos = tasks.map(t => ({ t, ...taskInfo(t) }));
  const goal = tasks.reduce((a, t) => a + t.n, 0);
  const doneN = infos.reduce((a, x) => a + Math.min(x.done, x.t.n), 0);
  const left = infos.filter(x => !x.ok);
  const allOk = tasks.length && !left.length;
  const si = streakInfo();

  let html = '';
  if (S.active) {
    const a = S.active;
    html += `<button class="card resume ripple" id="btnResume"><span class="ms">play_circle</span><div class="txt"><b>続きから再開</b><span>${esc(modName(a.mod, a.mode))}・${a.idx + 1}/${a.queue.length}問目</span></div><span class="ms">chevron_right</span></button>`;
  }
  html += `
  <article class="card filled hero ${allOk ? 'done' : ''}" id="heroCard">
    <div class="hero-ring">
      <svg viewBox="0 0 120 120" class="ring" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-track"/><circle cx="60" cy="60" r="52" class="ring-bar" id="ringBar"/></svg>
      <div class="ring-label"><span class="ring-num" id="ringNum">0</span><span class="ring-of">/ ${goal}</span></div>
    </div>
    <div class="hero-body">
      <p class="hero-title">${allOk ? '今日はぜんぶ完了！' : tasks.length ? `あと ${left.length}メニュー` : 'メニューが空です'}</p>
      <p class="hero-sub">${allOk ? 'おかわりや苦手の復習もできます' : left.length ? `次は ${esc(modName(left[0].t.mod, left[0].t.mode))}` : '設定でメニューを追加'}</p>
      <p class="hero-pts"><span class="ms">bolt</span>今日 ${xpToday()}pt</p>
      ${tasks.length ? `<div class="hero-btns"><button class="btn filled ripple" id="btnNextTask"><span class="ms">${allOk ? 'replay' : 'play_arrow'}</span>${allOk ? 'もう1セット' : doneN ? '続ける' : '始める'}</button><button class="btn quick ripple" id="btnQuick"><span class="ms">timer</span>3分モード</button><button class="btn quick ripple" id="btnQuickRev"><span class="ms">replay</span>3分復習</button></div>` : ''}
    </div>
  </article>
  <article class="card outlined streak">
    <div class="streak-head">
      <span class="ms fire ${si.cur ? 'lit' : ''}">local_fire_department</span>
      <div><p class="streak-num"><span id="streakNum">0</span><small>日連続</small></p>
      <p class="streak-sub">${si.todayDone ? '今日も達成！この調子' : si.cur ? 'メニューを全部終えるか、3分モードで記録が伸びます' : 'メニューを全部終えた日か、3分モードの日が記録になります'}</p></div>
      <button class="charm ripple ${si.charms ? '' : 'used'}" id="btnCharm" aria-label="お守りの説明"><span class="ms">shield</span>お守り${si.charms}</button>
    </div>
    <div class="week">${weekDots(si)}</div>
  </article>
  ${questCardHTML()}
  ${S.ses.some(s => s.day === today()) ? `<button class="card diary ripple" id="btnDiary"><span class="ms">edit_note</span><div class="txt"><b>Obsidianの日記に記録${S.diaryAt?.[today()] ? '（送信済み）' : ''}</b><span>今日の成績と、思考・読書で書いた答えを日記に残す</span></div><span class="ms">chevron_right</span></button>` : ''}
  <h2 class="section-title">今日のメニュー</h2>
  <div class="tasks">${infos.map((x, i) => `
    <button class="task ripple ${x.ok ? 'ok' : ''}" data-task="${esc(x.t.id)}" style="animation-delay:${i * 50}ms">
      <span class="lead tone-${x.m.tone}"><span class="ms">${x.m.modes.find(md => md.id === x.t.mode)?.icon || x.m.icon}</span></span>
      <span class="txt"><b>${esc(modName(x.t.mod, x.t.mode))}<small>${x.t.n}${x.m.unit}</small></b><span>${esc(x.sub)}</span>
        <i class="tbar"><i style="width:${Math.min(100, x.done / x.t.n * 100)}%"></i></i></span>
      <span class="trail ms">${x.ok ? 'check_circle' : 'play_arrow'}</span>
    </button>`).join('') || `<div class="empty"><span class="ms">playlist_add</span>設定 → 今日のメニュー で追加できます</div>`}
  </div>
  ${!Sync.user && !S.hideLoginTip ? `<div class="card tip"><span class="ms">cloud_sync</span><div class="txt"><b>ログインするとスマホとPCで記録を共有</b><span>設定 → アカウント からログインできます</span></div><button class="icon-btn ripple" id="btnTipClose" aria-label="閉じる"><span class="ms">close</span></button></div>` : ''}
  <h2 class="section-title">科目</h2>
  <div class="subj-grid">${MD.mods.map((m, i) => subjTile(m, i)).join('')}</div>
  <div style="height:16px"></div>`;
  $('#homeContent').innerHTML = html;

  requestAnimationFrame(() => {
    const bar = $('#ringBar'); if (bar) bar.style.strokeDashoffset = 326.73 * (1 - (goal ? Math.min(1, doneN / goal) : 0));
    countUp($('#ringNum'), doneN); countUp($('#streakNum'), si.cur, 700);
  });
  $('#btnNextTask')?.addEventListener('click', () => { buzz(8); const x = left[0] || infos[0]; startTask(x.t); });
  $('#btnResume')?.addEventListener('click', resumeSession);
  $('#btnQuick')?.addEventListener('click', () => { buzz(8); startQuick(); });
  $('#btnQuickRev')?.addEventListener('click', () => { buzz(8); startQuickReview(); });
  $('#btnCharm')?.addEventListener('click', () => {
    buzz(6);
    dialog({ icon: 'shield', title: `お守り ${si.charms}/${si.charmMax}`,
      body: `休んだ日があっても、お守りが1日につき1個身代わりになって、連続記録が切れません（自動で使われます）。<br><br>7日やるごとに1個もらえて、最大${si.charmMax}個までためられます。<br><b>${si.charms >= si.charmMax ? 'いまは満タンです' : `あと${si.nextIn}日で1個増えます`}</b>`,
      actions: [{ l: 'OK', primary: true }] });
  });
  $('#btnDiary')?.addEventListener('click', sendDiary);
  $('#btnTipClose')?.addEventListener('click', () => { S.hideLoginTip = true; save(); renderHome(); });
  $$('#homeContent .task').forEach(b => b.onclick = () => { buzz(6); startTask(taskById(b.dataset.task)); });
  $$('#homeContent .subj').forEach(b => b.onclick = () => { S.study.mod = b.dataset.mod; S.study.mode = MD.mod(b.dataset.mod).modes[0].id; S.study.filt = {}; save(); go('study'); });
}
function subjTile(m, i) {
  let line;
  if (m.kind === 'srs') {
    const items = m.items();
    const keys = items.map(it => m.key(it, m.modes[0].id));
    const mast = keys.filter(k => statusK(k) === 'master').length, seenN = keys.filter(seenK).length;
    line = `<i class="mini-stack"><i class="m" style="width:${mast / (items.length || 1) * 100}%"></i><i class="l" style="width:${(seenN - mast) / (items.length || 1) * 100}%"></i></i><small>${seenN}/${items.length}${m.unit} 学習・定着 ${mast}</small>`;
  } else {
    let n = 0, ok = 0; for (const s of S.ses) if (s.mod === m.id) { n += s.n; ok += s.ok; }
    line = `<small>${n ? `これまで ${n}問・正答率 ${Math.round(ok / n * 100)}％` : '問題は無限に自動で出ます'}</small>`;
  }
  return `<button class="subj ripple tone-${m.tone}" data-mod="${m.id}" style="animation-delay:${i * 60}ms"><span class="ms">${m.icon}</span><b>${esc(m.name)}</b>${line}</button>`;
}
function weekDots(si = streakInfo()) {
  const t = today(); let h = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(t, -i), st = dayStat(d), met = dayDone(d), fz = si.frozen.includes(d);
    h += `<div class="wd ${met ? 'done' : fz ? 'frozen' : st.part ? 'part' : ''} ${i === 0 ? 'today' : ''}"><i>${met ? `<span class="ms">${goalMetOn(d) ? 'check' : 'timer'}</span>` : fz ? '<span class="ms">shield</span>' : st.part ? '<span class="ms">more_horiz</span>' : ''}</i>${WD[parseD(d).getDay()]}</div>`;
  }
  return h;
}
function startTask(t) {
  const m = MD.mod(t.mod);
  const left = t.n - taskDone(t);
  const n = left > 0 ? left : t.n;
  // 途中までやっていたら、その続きから
  if (S.active && S.active.task === t.id && (S.active.day || today()) === today()) { resumeSession(); return; }
  const queue = m.kind === 'srs' ? buildDailySRS(m, t.mode, n) : m.generate(t.mode, n, t.filt || {}, { review: false });
  if (!queue.length) { snack('出題できる問題がありません'); return; }
  startSession({ mod: t.mod, mode: t.mode, kind: 'daily', task: t.id, queue, filt: t.filt || {} });
}

/* =========================================================
   自由に学習
   ========================================================= */
function segmented(el, opts, value, onChange) {
  el.innerHTML = opts.map(o => `<button role="radio" aria-checked="${o.v === value}" data-v="${o.v}"><span class="ms">check</span>${esc(o.l)}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; buzz(4); const o = opts.find(x => String(x.v) === b.dataset.v); onChange(o.v); };
}
function studyPoolSize() {
  const st = S.study, m = MD.mod(st.mod);
  if (m.kind === 'gen') return Infinity;
  return m.pool(st.mode, st.filt).length;
}
function renderStudy() {
  const st = S.study;
  if (!MD.mod(st.mod)) st.mod = MD.mods[0].id;
  const m = MD.mod(st.mod);
  if (!m.modes.find(x => x.id === st.mode)) st.mode = m.modes[0].id;
  st.filt = st.filt || {};
  (m.filters || []).forEach(f => { if (f.def !== undefined && st.filt[f.id] === undefined) st.filt[f.id] = f.def; });

  const picks = m.kind === 'srs'
    ? [{ v: 'auto', l: 'おまかせ' }, { v: 'random', l: 'ランダム' }, { v: 'weak', l: '苦手優先' }, { v: 'new', l: '未学習優先' }]
    : [{ v: 'auto', l: '新しい問題' }, { v: 'review', l: '間違えた問題だけ' }];
  if (!picks.find(p => p.v === st.pick)) st.pick = 'auto';

  let html = `<div class="field-block"><p class="label">科目</p><div class="subj-pick">${MD.mods.map(x => `
      <button class="sp ripple tone-${x.tone} ${x.id === st.mod ? 'on' : ''}" data-mod="${x.id}"><span class="ms">${x.icon}</span><span>${esc(x.short)}</span></button>`).join('')}</div>
      <p class="hint">${esc(m.desc)}</p></div>
    <div class="field-block"><p class="label">形式</p><div class="segmented ${m.modes.length > 3 ? 'wrap' : ''}" id="segMode"></div></div>`;
  (m.filters || []).forEach(f => {
    html += `<div class="field-block"><div class="label-row"><p class="label">${esc(f.label)}</p>${f.type === 'chips' ? `<button class="btn text small ripple" data-all="${f.id}">すべて</button>` : ''}</div>
      ${f.type === 'seg' ? `<div class="segmented" data-filt="${f.id}"></div>` : `<div class="chips" data-filt="${f.id}"></div>`}</div>`;
  });
  html += `<div class="field-block"><p class="label">出題数</p>
      <div class="count-row">
        <button class="icon-btn tonal ripple" id="cntMinus" aria-label="減らす"><span class="ms">remove</span></button>
        <div class="count-display"><span id="cntValue">${st.count}</span><small>${m.unit}</small></div>
        <button class="icon-btn tonal ripple" id="cntPlus" aria-label="増やす"><span class="ms">add</span></button>
      </div>
      <input type="range" class="slider" id="cntSlider" min="1" max="100" value="${st.count}" aria-label="出題数">
      <div class="chips" id="cntPresets"></div><p class="hint" id="poolHint"></p></div>
    <div class="field-block"><p class="label">出題の選び方</p><div class="segmented wrap" id="segPick"></div></div>
    <div class="fab-space"></div>`;
  $('#studyContent').innerHTML = html;

  $$('#studyContent .sp').forEach(b => b.onclick = () => { buzz(5); st.mod = b.dataset.mod; st.mode = MD.mod(st.mod).modes[0].id; st.filt = {}; save(); renderStudy(); });
  segmented($('#segMode'), m.modes.map(x => ({ v: x.id, l: x.name })), st.mode, v => { st.mode = v; save(); renderStudy(); });
  (m.filters || []).forEach(f => {
    const el = $(`[data-filt="${f.id}"]`);
    if (f.type === 'seg') segmented(el, f.opts, st.filt[f.id], v => { st.filt[f.id] = v; if (m.filters.some(x => x.dep === f.id)) m.filters.filter(x => x.dep === f.id).forEach(x => delete st.filt[x.id]); save(); renderStudy(); });
    else {
      const opts = f.opts(st.filt);
      const sel = new Set(st.filt[f.id] || []);
      el.innerHTML = opts.map(o => `<button class="chip ripple" aria-pressed="${sel.has(o.v)}" data-v="${esc(o.v)}"><span class="ms">check</span>${esc(o.l)}${o.n ? ` <span class="n">${o.n}</span>` : ''}</button>`).join('');
      el.onclick = e => {
        const b = e.target.closest('.chip'); if (!b) return; buzz(4);
        const o = opts.find(x => String(x.v) === b.dataset.v);
        const cur = new Set(st.filt[f.id] || []);
        cur.has(o.v) ? cur.delete(o.v) : cur.add(o.v);
        st.filt[f.id] = [...cur]; save(); renderStudy();
      };
      $(`[data-all="${f.id}"]`).onclick = () => { st.filt[f.id] = []; save(); renderStudy(); };
    }
  });
  segmented($('#segPick'), picks, st.pick, v => { st.pick = v; save(); renderStudy(); });
  const setCount = (v, bump = true) => {
    const max = Math.min(studyPoolSize(), 200);
    st.count = Math.max(1, Math.min(v, max)); save();
    const el = $('#cntValue'); el.textContent = st.count;
    if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    const sl = $('#cntSlider'); sl.max = Math.min(max, 100); sl.value = Math.min(st.count, sl.max);
    sl.style.setProperty('--p', ((sl.value - 1) / Math.max(1, sl.max - 1) * 100) + '%');
    updateStudyHint();
  };
  $('#cntMinus').onclick = () => { buzz(4); setCount(st.count - 1); };
  $('#cntPlus').onclick = () => { buzz(4); setCount(st.count + 1); };
  $('#cntSlider').oninput = e => setCount(+e.target.value, false);
  const pool = studyPoolSize();
  const presets = [5, 10, 15, 20, 30, 50].filter(n => n < pool);
  if (pool !== Infinity && pool <= 200) presets.push(pool);
  $('#cntPresets').innerHTML = presets.map(n => `<button class="chip ripple" data-n="${n}" aria-pressed="${st.count === n}"><span class="ms">check</span>${n === pool ? `全部（${n}）` : n}</button>`).join('');
  $('#cntPresets').onclick = e => { const b = e.target.closest('.chip'); if (b) { buzz(4); setCount(+b.dataset.n); $$('#cntPresets .chip').forEach(c => c.setAttribute('aria-pressed', c === b)); } };
  setCount(st.count, false);
  $('#fabStart').onclick = startStudy;
}
function updateStudyHint() {
  const st = S.study, m = MD.mod(st.mod);
  let hint;
  if (m.kind === 'srs') {
    const pool = m.pool(st.mode, st.filt);
    const keys = pool.map(it => m.key(it, st.mode));
    hint = `範囲：${pool.length}${m.unit}（未学習 ${keys.filter(k => !seenK(k)).length}・復習期限 ${keys.filter(k => dueK(k)).length}・定着 ${keys.filter(k => statusK(k) === 'master').length}）`;
  } else hint = `間違えてやり直し待ちの問題：${m.reviewCount(st.mode)}問`;
  $('#poolHint').textContent = hint;
  $('#fabLabel').textContent = `${st.count}${m.unit}で開始`;
}
function startStudy() {
  const st = S.study, m = MD.mod(st.mod);
  let queue;
  if (m.kind === 'srs') queue = buildCustomSRS(m, st.mode, st.count, st.pick, st.filt);
  else queue = m.generate(st.mode, st.count, st.filt, st.pick === 'review' ? { reviewOnly: true } : { review: false });
  if (!queue.length) { snack(st.pick === 'review' ? 'やり直し待ちの問題はありません' : '範囲に問題がありません'); return; }
  buzz(10);
  startSession({ mod: st.mod, mode: st.mode, kind: 'free', queue, filt: st.filt });
}

/* =========================================================
   出題
   ========================================================= */
let SES = null, shownAt = 0, flipped = false, answered = false, curQ = null;
function startSession({ mod, mode, kind, task, queue, filt, label, mix }) {
  if (S.active && Object.keys(S.active.first || {}).length) flushPartial(S.active);
  SES = {
    day: today(), t: Date.now(),
    id: uid(), mod, mode, kind, task: task || null, label: label || '', filt: filt || {}, mix: !!mix,
    queue: queue.map(e => {
      const mm = MD.mod(e.mod || mod);
      const o = mm.kind === 'srs' ? { key: e.key, id: e.item.id } : { key: e.key, item: e.item, review: !!e.review };
      if (e.mod) { o.mod = e.mod; o.mode = e.mode; }
      return o;
    }),
    idx: 0, phase: 'main', retry: [], first: {}, ms: 0, nw: 0, ty: {}, qc: {}, started: Date.now(), pts: 0, combo: 0, best: 0,
  };
  S.active = SES; save();
  openSession();
}
/** 途中でやめたセッションの、答えた分だけを記録に残す（連続記録やポイントがずれないように） */
function flushPartial(ses) {
  const keys = Object.keys(ses.first); if (!keys.length) return;
  const groups = {};
  for (const k of keys) { const e = ses.queue.find(x => x.key === k); const mod = e?.mod || ses.mod; (groups[mod] || (groups[mod] = [])).push(k); }
  const nAll = keys.length, day = ses.day || today();
  S.active = null;
  const wasMet = dayStat(day).met;
  let last = null;
  for (const [mod, ks] of Object.entries(groups)) {
    if (!MD.mod(mod)) continue;
    const e0 = ses.queue.find(x => x.key === ks[0]);
    const ok = ks.filter(k => ses.first[k] !== 'again').length;
    const rec = { id: uid(), day, at: Date.now(), mod, mode: e0?.mode || ses.mode, kind: ses.kind === 'quick' ? 'free' : ses.kind, task: ses.mix ? null : ses.task, n: ks.length, ok,
      ms: Math.round((ses.ms || 0) * ks.length / nAll), nw: ses.mix ? 0 : (ses.nw || 0), miss: ks.filter(k => ses.first[k] === 'again'), pts: Math.round((ses.pts || 0) * ks.length / nAll), best: 0, partial: true };
    S.ses.unshift(rec); S.sync.dirtyS[rec.id] = 1; last = rec;
  }
  if (last && !wasMet && dayStat(day).met) last.allDone = true;
  save(); Sync.soon(1500);
}
function resumeSession() { SES = S.active; if (!SES || !MD.mod(SES.mod)) { S.active = null; save(); renderHome(); return; } openSession(); }
function openSession() {
  openLayer('session');
  pushLayer('session', () => hideLayer('session'), () => { confirmQuit(); return false; });
  showQ();
}
function confirmQuit() {
  const n = Object.keys(SES.first).length;
  dialog({
    icon: 'pause_circle', title: '中断しますか？',
    body: n ? `ここまでの ${n}問 の結果は記録済みです。あとで「続きから再開」できます。` : 'あとで「続きから再開」できます。',
    actions: [{ l: '続ける' }, { l: '中断する', primary: true, fn: () => { stopTimer(); closeLayers(1); SES = null; renderCurrentTab(); } }],
  });
}
$('#btnQuit').onclick = () => confirmQuit();

const curE = () => SES.queue[SES.idx];
function itemOf(e) { const m = MD.mod(SES.mod); return m.kind === 'srs' ? m.get(e.id) : e.item; }
function showQ() {
  const e = curE();
  if (!e) return finishSession();
  if (SES.mix) { SES.mod = e.mod; SES.mode = e.mode; }
  const m = MD.mod(SES.mod), it = itemOf(e);
  if (!it) { SES.idx++; return showQ(); }
  flipped = false; answered = false; shownAt = Date.now();
  const n = SES.queue.length, i = SES.idx;
  $('#sessCount').textContent = `${i + 1} / ${n}`;
  $('#sessBar').style.width = (i / n * 100) + '%';
  // 問題（選択肢の並びを保つため、作った問題は覚えておく）
  const qk = SES.phase + ':' + e.key;
  if (!SES.qc[qk]) SES.qc[qk] = m.question(it, SES.mode);
  curQ = SES.qc[qk];
  const st = P(e.key);
  const tag = SES.phase === 'retry' ? '<span class="badge err"><span class="ms">replay</span>やり直し</span>'
    : e.review ? '<span class="badge err"><span class="ms">history</span>前に間違えた問題</span>'
    : m.kind === 'srs' && !(st && st.s) ? '<span class="badge new"><span class="ms">fiber_new</span>はじめて</span>'
    : m.kind === 'srs' && dueK(e.key) ? '<span class="badge"><span class="ms">history</span>復習</span>' : '';
  $('#sessPhase').innerHTML = `<span class="badge">${esc(SES.kind === 'quick' ? '3分モード' : SES.kind === 'daily' ? '今日のメニュー' : SES.kind === 'weak' ? '苦手の復習' : SES.kind === 'review' ? (SES.label || '復習') : '自由に学習')}・${esc(modName(SES.mod, SES.mode))}</span>${tag}`;
  stopTimer();
  ({ flash: renderFlash, choice: renderChoice, write: renderWrite, number: renderNumber, fermi: renderFermi, think: renderThink })[curQ.type](curQ);
  if (curQ.speakFront && S.set.speak) setTimeout(() => window.mdSpeak?.(curQ.speakFront), 250);
}
function hideStages(show) {
  $('#session').classList.remove('writing');
  $('#flip').classList.toggle('show', show === 'flip');
  $('#quiz').classList.toggle('show', show === 'quiz');
  $('#quiz').className = 'quiz' + (show === 'quiz' ? ' show' : '');
}

/* --- カード --- */
function renderFlash(q) {
  hideStages('flip');
  const flip = $('#flip');
  flip.classList.remove('flipped', 'swipe-l', 'swipe-r', 'dealt'); $('#flipInner').style.transform = '';
  $('#faceFront').innerHTML = `<div class="q-meta">${q.badges || ''}</div>${q.front}<p class="tap-hint"><span class="ms">touch_app</span>タップして答えを見る</p>`;
  $('#faceBack').innerHTML = `<div class="q-meta">${q.badges || ''}</div>${q.back}`;
  $('#faceFront').scrollTop = 0; $('#faceBack').scrollTop = 0;
  void flip.offsetWidth; flip.classList.add('dealt');
  $('#sessActions').innerHTML = `<button class="btn tonal big ripple" id="btnReveal"><span class="ms">visibility</span>答えを見る</button>`;
  $('#btnReveal').onclick = reveal;
}
function reveal() {
  if (flipped || curQ.type !== 'flash') return;
  flipped = true; buzz(6);
  const flip = $('#flip'); flip.classList.remove('dealt'); flip.classList.add('flipped');
  gradeButtons('わからない', '思い出せた', 'すぐ分かった');
}
function gradeButtons(a, h, g, labels = ['もう一度', 'あいまい', '覚えた']) {
  $('#sessActions').innerHTML = `
    <button class="btn error grade ripple" data-g="again"><span>${labels[0]}</span><small>${a}</small></button>
    <button class="btn tonal grade ripple" data-g="hard"><span>${labels[1]}</span><small>${h}</small></button>
    <button class="btn filled grade ripple" data-g="good"><span>${labels[2]}</span><small>${g}</small></button>`;
}
$('#flip').addEventListener('click', () => { if (!flipped && !dragMoved) reveal(); });
$('#sessActions').addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (b) gradeSelf(b.dataset.g);
  if (e.target.closest('#btnNext')) nextQ();
});
let dragX = 0, dragStart = null, dragMoved = false;
$('#flip').addEventListener('pointerdown', e => { if (!flipped || answered || e.target.closest('[data-say]')) return; dragStart = { x: e.clientX, y: e.clientY }; dragMoved = false; dragX = 0; });
addEventListener('pointermove', e => {
  if (!dragStart) return;
  const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
  if (!dragMoved && Math.abs(dx) < 12) return;
  if (!dragMoved && Math.abs(dy) > Math.abs(dx)) { dragStart = null; return; }
  dragMoved = true; dragX = dx;
  const inner = $('#flipInner'); inner.style.transition = 'none';
  inner.style.transform = `rotateY(180deg) translateX(${-dx}px) rotate(${-dx / 25}deg)`;
});
addEventListener('pointerup', () => {
  if (!dragStart) return;
  const inner = $('#flipInner'); dragStart = null; inner.style.transition = '';
  inner.style.transform = '';
  if (dragMoved && Math.abs(dragX) > 90) gradeSelf(dragX > 0 ? 'good' : 'again');
  setTimeout(() => dragMoved = false, 0);
});
function gradeSelf(g) {
  if (answered) return;
  if (curQ.type === 'flash' && !flipped) return;
  if ((curQ.type === 'write' || curQ.type === 'fermi' || curQ.type === 'think') && !flipped) return;
  answered = true;
  buzz(g === 'good' ? 12 : g === 'again' ? [20, 30, 20] : 8);
  recordAnswer(g);
  if (curQ.type === 'flash') { $('#flip').classList.add(g === 'again' ? 'swipe-l' : 'swipe-r'); setTimeout(nextQ, 260); }
  else { $('#quiz').classList.add('leave'); setTimeout(nextQ, 200); }
}

/* --- 4択 --- */
function renderChoice(q) {
  hideStages('quiz');
  const qz = $('#quiz'); qz.scrollTop = 0;
  qz.innerHTML = `<div class="prompt"><div class="q-meta">${q.badges || ''}</div>${q.prompt}</div>
    <div class="opts" id="opts">${q.opts.map((o, i) => `<button class="opt ripple ${q.termOpts ? 'term-opt' : ''}" data-i="${i}"><span class="key">${i + 1}</span><span>${o.html}</span></button>`).join('')}</div><div id="explain"></div>`;
  $('#sessActions').innerHTML = `<button class="btn tonal big ripple" id="btnDontKnow"><span class="ms">help</span>わからない</button>`;
  $('#btnDontKnow').onclick = () => answerChoice(-1);
}
$('#quiz').addEventListener('click', e => { const o = e.target.closest('.opt'); if (o && !answered && curQ?.type === 'choice') answerChoice(+o.dataset.i); });
function answerChoice(i) {
  if (answered) return;
  const ok = i >= 0 && curQ.opts[i].ok;
  $$('#opts .opt').forEach((o, j) => {
    if (curQ.opts[j].ok) { o.classList.add('correct'); o.querySelector('.key').innerHTML = '<span class="ms">check</span>'; }
    else if (j === i) { o.classList.add('wrong'); o.querySelector('.key').innerHTML = '<span class="ms">close</span>'; }
    else o.classList.add('dim');
  });
  $('#opts').classList.add('locked');
  buzz(ok ? 15 : [30, 40, 30]);
  showExplain(ok, i >= 0 ? '' : '答えはこちら');
  recordAnswer(ok ? 'good' : 'again');
  answered = true;
  if (curQ.speakAfter && S.set.speak) window.mdSpeak?.(curQ.speakAfter);
  nextButton();
}
function showExplain(ok, alt, extra = '') {
  $('#explain').innerHTML = `<div class="explain"><div class="verdict ${ok ? 'ok' : 'ng'}"><span class="ms">${ok ? 'check_circle' : 'cancel'}</span>${ok ? '正解！' : alt || '不正解'}${extra}</div><div style="margin-top:12px">${curQ.explain}</div></div>`;
  setTimeout(() => $('#explain .explain')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 250);
}
function nextButton() {
  $('#sessActions').innerHTML = `<button class="btn filled big ripple" id="btnNext">次へ<span class="ms" style="margin:0 -6px 0 0">arrow_forward</span></button>`;
  setTimeout(() => $('#btnNext')?.focus({ preventScroll: true }), 50);
}

/* --- 書き（手書きで自己採点） --- */
let pad2 = null;
function renderWrite(q) {
  hideStages('quiz');
  const qz = $('#quiz'); qz.scrollTop = 0;
  $('#session').classList.add('writing');
  qz.innerHTML = `<div class="prompt"><div class="q-meta">${q.badges || ''}</div>${q.prompt}</div>
    <div class="wpad-wrap"><canvas class="wpad" id="wpad"></canvas><div class="wpad-ans" id="wpadAns"></div></div>
    <div class="wpad-tools"><button class="btn text small ripple" id="wUndo"><span class="ms">undo</span>1画もどす</button><button class="btn text small ripple" id="wClear"><span class="ms">ink_eraser</span>全部消す</button></div>
    <div id="explain"></div>`;
  pad2 = makePad($('#wpad'), q.cells);
  $('#wUndo').onclick = () => pad2.undo();
  $('#wClear').onclick = () => pad2.clear();
  $('#sessActions').innerHTML = `<button class="btn tonal big ripple" id="btnRevealW"><span class="ms">visibility</span>答え合わせ</button>`;
  $('#btnRevealW').onclick = revealWrite;
}
function revealWrite() {
  if (flipped) return;
  flipped = true; buzz(6);
  const ans = $('#wpadAns');
  ans.innerHTML = [...curQ.answerText].map(ch => `<span>${esc(ch)}</span>`).join('');
  ans.style.setProperty('--cells', curQ.cells);
  ans.classList.add('show');
  // 答えが出たあとも書ける：お手本をなぞって練習
  $('.wpad-tools')?.insertAdjacentHTML('afterend', '<p class="hint wpad-trace"><span class="ms">draw</span>お手本の上をなぞって練習できます（「全部消す」で書き直し）</p>');
  $('#explain').innerHTML = `<div class="explain">${curQ.explain}</div>`;
  setTimeout(() => $('#explain .explain')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 250);
  gradeButtons('書けなかった', '少し違った', '正しく書けた', ['×', '△', '○']);
}
function makePad(cv, cells) {
  const wrap = cv.parentElement;
  // マスをなるべく大きく：横に並べる数を変えて、いちばん大きくなる並べ方を選ぶ（縦に並べることもある）
  // 高さは、マスの上端から下のボタン（答え合わせ・1画もどす）までに収まる分
  const top = wrap.getBoundingClientRect().top, foot = $('#sessActions')?.offsetHeight || 80;
  const W = wrap.clientWidth, Hmax = Math.max(220, innerHeight - top - foot - 56);
  let cols = cells, cell = 0;
  for (let c = 1; c <= cells; c++) {
    const rows = Math.ceil(cells / c), sz = Math.floor(Math.min(W / c, Hmax / rows, 280));
    if (sz > cell) { cell = sz; cols = c; }
  }
  const rowsN = Math.ceil(cells / cols);
  const H = cell * rowsN, w = cell * cols;
  wrap.style.setProperty('--cols', cols);
  const dpr = devicePixelRatio || 1;
  cv.style.width = w + 'px'; cv.style.height = H + 'px';
  wrap.style.setProperty('--cell', cell + 'px');
  cv.width = w * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const strokes = []; let cur = null;
  const ink = () => getComputedStyle(document.documentElement).getPropertyValue('--md-on-surface').trim() || '#000';
  const guide = () => getComputedStyle(document.documentElement).getPropertyValue('--md-outline-variant').trim() || '#ccc';
  function draw() {
    ctx.clearRect(0, 0, w, H);
    ctx.strokeStyle = guide(); ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    for (let i = 0; i < cells; i++) {
      const x0 = (i % cols) * cell, y0 = Math.floor(i / cols) * cell;
      ctx.beginPath(); ctx.moveTo(x0 + cell / 2, y0 + 8); ctx.lineTo(x0 + cell / 2, y0 + cell - 8); ctx.moveTo(x0 + 8, y0 + cell / 2); ctx.lineTo(x0 + cell - 8, y0 + cell / 2); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let i = 0; i < cells; i++) {
      const x0 = (i % cols) * cell, y0 = Math.floor(i / cols) * cell;
      if (i % cols) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); ctx.stroke(); }
      if (y0) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); ctx.stroke(); }
    }
    ctx.strokeStyle = ink(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of strokes) {
      if (!s.length) continue;
      ctx.beginPath(); ctx.moveTo(s[0].x, s[0].y);
      for (let i = 1; i < s.length; i++) {
        const p = s[i];
        ctx.lineWidth = Math.max(2.5, cell / 28) * (0.75 + (p.p || .5) * .5);
        const mx = (s[i - 1].x + p.x) / 2, my = (s[i - 1].y + p.y) / 2;
        ctx.quadraticCurveTo(s[i - 1].x, s[i - 1].y, mx, my);
      }
      if (s.length === 1) { ctx.lineWidth = cell / 24; ctx.lineTo(s[0].x + .1, s[0].y); }
      ctx.stroke();
    }
  }
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pressure || .5 }; };
  // 長押しで文字が選ばれたり、コピーのメニューが出たりしないようにする
  const noSel = e => e.preventDefault();
  cv.oncontextmenu = noSel; wrap.onselectstart = noSel; cv.ontouchstart = e => { if (e.cancelable) e.preventDefault(); };
  cv.onpointerdown = e => { e.preventDefault(); getSelection()?.removeAllRanges(); cv.setPointerCapture(e.pointerId); cur = [pos(e)]; strokes.push(cur); draw(); };
  cv.onpointermove = e => { if (!cur) return; e.preventDefault(); cur.push(pos(e)); draw(); };
  cv.onpointerup = cv.onpointercancel = () => { cur = null; };
  draw();
  return { undo() { strokes.pop(); draw(); }, clear() { strokes.length = 0; draw(); }, get empty() { return !strokes.length; } };
}

/* --- 暗算（テンキーで入力） --- */
let numBuf = '', timerId = null;
function stopTimer() { clearInterval(timerId); timerId = null; }
function renderNumber(q) {
  hideStages('quiz');
  numBuf = '';
  const qz = $('#quiz'); qz.classList.add('num'); qz.scrollTop = 0;
  qz.innerHTML = `<div class="prompt"><div class="q-meta">${q.badges || ''}<span class="badge timer"><span class="ms">timer</span><span id="tmr">0.0</span>秒</span></div>${q.prompt}</div>
    <div id="explain"></div>
    <div class="pad-dock"><div class="num-disp" id="numDisp"><span id="numVal" class="ph">答えを入力</span><small>${esc(q.unit)}</small></div>
    ${q.calc ? calcPadHTML() : `<div class="keypad" id="keypad">${['7', '8', '9', '4', '5', '6', '1', '2', '3', q.neg ? '−' : '00', '0', '.'].map(k => `<button class="key ripple" data-k="${k}">${k}</button>`).join('')}
      <button class="key fn ripple" data-k="bs" aria-label="1文字消す"><span class="ms">backspace</span></button>
      <button class="key ok ripple" data-k="ok"><span class="ms">keyboard_return</span>決定</button></div>`}</div>`;
  $('#sessActions').innerHTML = '';
  const t0 = Date.now();
  timerId = setInterval(() => { const el = $('#tmr'); if (el) el.textContent = ((Date.now() - t0) / 1000).toFixed(1); }, 100);
  $('#keypad').onclick = e => { const b = e.target.closest('[data-k]'); if (b) numKey(b.dataset.k); };
  if (q.calc) calcShow();
}
/* --- 思考トレーニング（フェルミ推定・書く問題）とClaude連携 --- */
function openClaude(text) {
  try { navigator.clipboard?.writeText(text); } catch (e) { }
  const url = 'https://claude.ai/new?q=' + encodeURIComponent(text);
  window.open(url.length < 14000 ? url : 'https://claude.ai/new', '_blank', 'noopener');
  snack('依頼文をコピーしました。入っていなければ貼り付けて送信してください', 5000);
}
function claudeBtnHTML() { return `<button class="btn claude ripple" id="btnClaude"><span class="ms">forum</span>Claudeで添削してもらう</button>`; }
function noteThink(text) {
  const e = curE(); if (!SES.th) SES.th = [];
  SES.th = SES.th.filter(t => t.id !== e.id); SES.th.push({ id: e.id, a: String(text).slice(0, 1500) });
}
const thinkGrade = () => gradeButtons('お手本と離れていた', '半分くらい', 'お手本に近い', ['もう一度', 'まあまあ', 'できた']);

/* フェルミ推定：①要素と記号を選んで式を組み立てる → ②数字を入れる → ③答え合わせ */
let fm = null;
const FM_OPS = ['+', '−', '×', '÷'];
function fmCatOf(name) {
  if (/割合|率|具合|シェア/.test(name)) return '割合';
  if (/単価|円|売上|値段|料金|支出/.test(name)) return 'お金';
  if (/面積|延長|km|間隔/.test(name)) return '広さ・長さ';
  if (/倍/.test(name)) return '比べる';
  if (/時間|日数|寿命|年数|1か月の日|1週間の日/.test(name)) return '時間';
  if (/回数|回転|間隔|給油する|受け取る|買う本数|飲む|行く|買う/.test(name)) return '回数・頻度';
  if (/客数|来店|さばく|配る|売る|処理|患者|会計|作る|給油/.test(name)) return '1つあたりの量';
  if (/店|校|台|駅|レジ|市区町村|大学|席/.test(name)) return '店・場所・設備';
  return '人・世帯';
}
// 要素の一覧（共通の要素＋この問題のお手本の要素）。お手本の数字は答え合わせまで見せない
function fmPalette(x) {
  const P = {};
  for (const [c, list] of Object.entries(window.SHIKOU.parts)) P[c] = list.map(s => { const [n, u] = s.split('|'); return { n, u: u || '' }; });
  for (const s of x.splits) for (const f of s.f) {
    const c = fmCatOf(f[0]);
    if (!Object.values(P).some(l => l.some(e => e.n === f[0]))) (P[c] || (P[c] = [])).push({ n: f[0], u: f[2] || '' });
  }
  for (const c in P) P[c] = shuffle(P[c]);
  return P;
}
function fmModelVal(x, name) { for (const s of x.splits) for (const f of s.f) if (f[0] === name) return { v: f[1], u: f[2] || '' }; return null; }

function renderFermi(q) {
  hideStages('quiz');
  const x = q.item;
  fm = { toks: [], vals: [], cur: 0, step: 1, pal: fmPalette(x), cat: null, find: '' };
  fm.cat = Object.keys(fm.pal)[0];
  // アプリを閉じても、作りかけの式と数字は残す
  const d = SES.fmd;
  if (d && d.key === curE().key) {
    fm.toks = d.toks || []; fm.vals = (d.vals || []).map(v => v == null ? NaN : v); fm.cur = Math.min(d.cur ?? fm.toks.length, fm.toks.length);
    if (d.own?.length) fm.pal['自分で作った'] = d.own;
  }
  const qz = $('#quiz'); qz.scrollTop = 0;
  qz.innerHTML = `<div class="prompt"><div class="q-meta">${q.badges}</div><p class="q-desc" style="text-align:left">${esc(x.q)}</p></div>
    <div id="fmBody"></div><div id="explain"></div>`;
  if (d && d.key === curE().key && d.step === 2 && !fmValid(fm.toks)) fmStep2(); else fmStep1();
}
let fmSaveT = null;
function fmSaveDraft() {
  if (!SES || !fm) return;
  SES.fmd = { key: curE().key, toks: fm.toks, vals: fm.vals.map(v => isFinite(v) ? v : null), cur: fm.cur, step: fm.step, own: fm.pal['自分で作った'] || [] };
  clearTimeout(fmSaveT); fmSaveT = setTimeout(save, 400);
}
/* ① 式を組み立てる */
function fmValid(toks) {
  if (!toks.length) return '要素を選んで式を作ろう';
  let depth = 0, prev = null;
  for (const t of toks) {
    const kind = t.t === 'el' ? 'v' : t.v === '(' ? 'o' : t.v === ')' ? 'c' : 'op';
    if (kind === 'v' && (prev === 'v' || prev === 'c')) return '要素と要素のあいだに記号（×や÷）を入れよう';
    if (kind === 'op' && (prev === null || prev === 'op' || prev === 'o')) return '記号の前には要素が必要です';
    if (kind === 'o' && (prev === 'v' || prev === 'c')) return '（ の前に記号を入れよう';
    if (kind === 'c') { if (prev === 'op' || prev === 'o' || prev === null) return '） の前には要素が必要です'; depth--; if (depth < 0) return '） が多すぎます'; }
    if (kind === 'o') depth++;
    prev = kind;
  }
  if (prev === 'op' || prev === 'o') return '式の最後が記号で終わっています';
  if (depth > 0) return '） を閉じよう';
  return '';
}
function fmTokHTML(t, i, withVal) {
  if (t.t !== 'el') return `<span class="fm-tok op" data-i="${i}">${esc(t.v)}</span>`;
  const v = withVal ? fm.vals[i] : null;
  return `<span class="fm-tok el" data-i="${i}">${esc(t.n)}${withVal ? `<b>${isFinite(v) ? fmtBig(v) + esc(t.u) : '?'}</b>` : ''}</span>`;
}
function fmStep1() {
  fm.step = 1;
  const cats = Object.keys(fm.pal);
  $('#fmBody').innerHTML = `
    <p class="fm-step"><b>1</b>要素と記号を選んで、式を組み立てよう</p>
    <div class="fm-formula" id="fmFormula"></div>
    <div class="fm-ops">${[...FM_OPS, '(', ')'].map(o => `<button class="key op ripple" data-op="${o}">${o}</button>`).join('')}
      <button class="key fn ripple" data-act="left" aria-label="カーソルを左へ"><span class="ms">chevron_left</span></button>
      <button class="key fn ripple" data-act="right" aria-label="カーソルを右へ"><span class="ms">chevron_right</span></button>
      <button class="key fn ripple" data-act="bs" aria-label="カーソルの前を1つ消す"><span class="ms">backspace</span></button></div>
    <p class="hint fm-help">式の中の要素や記号をタップすると、消したり、その前後に入れたりできます</p>
    <p class="fm-err" id="fmErr"></p>
    <div class="fm-find"><span class="ms">search</span><input id="fmFind" placeholder="要素をさがす（例：割合、客数）"></div>
    <div class="fm-cats" id="fmCats">${cats.map(c => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="fm-pal" id="fmPal"></div>
    <div class="fm-own"><input id="fmOwnN" placeholder="自分で要素を作る（例：1回で買う本数）"><input id="fmOwnU" placeholder="単位" style="width:64px"><button class="btn tonal small ripple" id="fmOwnAdd">足す</button></div>`;
  $('#sessActions').innerHTML = `<button class="btn filled big ripple" id="btnFmNext" disabled><span class="ms">edit</span>この式で数字を入れる</button>`;
  $('#btnFmNext').onclick = () => { if (!fmValid(fm.toks)) fmStep2(); };
  $('#fmBody').onclick = e => {
    const el = e.target.closest('.fm-el'), op = e.target.closest('[data-op]'), cat = e.target.closest('[data-cat]'), tok = e.target.closest('.fm-tok'), act = e.target.closest('[data-act]');
    if (el) fmPush({ t: 'el', n: el.dataset.n, u: el.dataset.u });
    else if (op) fmPush({ t: 'op', v: op.dataset.op });
    else if (cat) { fm.cat = cat.dataset.cat; fm.find = ''; $('#fmFind').value = ''; fmPal(); }
    else if (tok && fm.step === 1) fmTokMenu(+tok.dataset.i);
    else if (act) {
      const k = act.dataset.act; buzz(4);
      if (k === 'left') fm.cur = Math.max(0, fm.cur - 1);
      else if (k === 'right') fm.cur = Math.min(fm.toks.length, fm.cur + 1);
      else if (fm.cur > 0) { fm.toks.splice(fm.cur - 1, 1); fm.cur--; }
      fmFormula();
    }
    else if (e.target.closest('#fmFormula') && fm.step === 1) { fm.cur = fm.toks.length; fmFormula(); }
    else if (e.target.closest('#fmOwnAdd')) {
      const n = $('#fmOwnN').value.trim(); if (!n) return;
      const u = $('#fmOwnU').value.trim();
      (fm.pal['自分で作った'] || (fm.pal['自分で作った'] = [])).push({ n, u });
      $('#fmOwnN').value = ''; $('#fmOwnU').value = '';
      if (!$('#fmCats [data-cat="自分で作った"]')) $('#fmCats').insertAdjacentHTML('beforeend', '<button class="chip" data-cat="自分で作った">自分で作った</button>');
      fmPush({ t: 'el', n, u });
    }
  };
  $('#fmFind').oninput = e => { fm.find = e.target.value; fmPal(); };
  fmFormula(); fmPal();
}
function fmFormula() {
  const err = fmValid(fm.toks);
  const f = $('#fmFormula');
  f.classList.toggle('empty', !fm.toks.length); f.classList.remove('shake');
  fm.cur = Math.max(0, Math.min(fm.cur, fm.toks.length));
  const caret = '<span class="fm-caret" aria-hidden="true"></span>';
  f.innerHTML = fm.toks.length
    ? fm.toks.map((t, i) => (i === fm.cur ? caret : '') + fmTokHTML(t, i)).join('') + (fm.cur === fm.toks.length ? caret : '')
    : '<span class="ph">ここに式ができます</span>';
  $('#fmErr').textContent = fm.toks.length ? err : '';
  $('#btnFmNext').disabled = !!err;
  fmSaveDraft();
}
/** 式の中の要素をタップしたとき：消すか、その前後にカーソルを置くか */
function fmTokMenu(i) {
  const t = fm.toks[i]; if (!t) return;
  buzz(4);
  dialog({ icon: 'edit', title: `「${t.t === 'el' ? t.n : t.v}」`, body: 'どうしますか？', stack: true,
    actions: [
      { l: 'これを消す', primary: true, fn: () => { fm.toks.splice(i, 1); fm.vals.splice(i, 1); if (fm.cur > i) fm.cur--; buzz(4); fmFormula(); } },
      { l: 'この前に入れる（カーソルを置く）', fn: () => { fm.cur = i; fmFormula(); } },
      { l: 'この後ろに入れる（カーソルを置く）', fn: () => { fm.cur = i + 1; fmFormula(); } },
      { l: 'やめる' },
    ] });
}
function fmPal() {
  const q = fm.find.trim();
  const list = q ? Object.values(fm.pal).flat().filter(e => e.n.includes(q)) : fm.pal[fm.cat] || [];
  $$('#fmCats .chip').forEach(c => c.classList.toggle('on', !q && c.dataset.cat === fm.cat));
  $('#fmPal').innerHTML = list.map(e => `<button class="fm-el ripple" data-n="${esc(e.n)}" data-u="${esc(e.u)}">${esc(e.n)}${e.u ? `<small>${esc(e.u)}</small>` : ''}</button>`).join('') || '<p class="hint">見つかりません。下の「自分で作る」で足せます</p>';
}
function fmPush(t) {
  const last = fm.toks[fm.cur - 1];
  // 要素のあとに要素を選んだら止める（記号を考えてもらうため）
  if (t.t === 'el' && last && (last.t === 'el' || last.v === ')')) {
    snack('先に記号（× ÷ ＋ −）を選んでね');
    const f = $('#fmFormula'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); return;
  }
  fm.toks.splice(fm.cur, 0, t); fm.vals.splice(fm.cur, 0, NaN); fm.cur++; buzz(4);
  fmFormula();
}
/* ② 数字を入れる */
function fmExpr(vals) {
  return fm.toks.map((t, i) => t.t === 'el' ? `(${vals[i]})` : t.v).join('');
}
function fmResult() { try { if (fm.toks.some((t, i) => t.t === 'el' && !isFinite(fm.vals[i]))) return NaN; return calcEval(fmExpr(fm.vals)); } catch (e) { return NaN; } }
function fmStep2() {
  fm.step = 2; fmSaveDraft();
  if (fm.vals.length !== fm.toks.length) fm.vals = fm.toks.map((t, i) => fm.vals[i]);
  $('#fmBody').innerHTML = `
    <p class="fm-step"><b>2</b>それぞれの数字を入れよう（「1.2億」「3万」「60%」でもOK）</p>
    <div class="fm-formula" id="fmFormula">${fm.toks.map((t, i) => fmTokHTML(t, i, true)).join('')}</div>
    <div class="fm-work">${fm.toks.map((t, i) => t.t !== 'el' ? '' : `
      <label class="fm-row"><span class="fm-name">${esc(t.n)}</span><input data-i="${i}" inputmode="decimal" autocomplete="off" placeholder="?" value="${isFinite(fm.vals[i]) ? fm.vals[i] : ''}"><span class="fm-u">${esc(t.u)}</span></label>`).join('')}
      <p class="fm-res" id="fmRes"></p></div>
    <button class="btn text small ripple" id="fmBack"><span class="ms">arrow_back</span>式を直す</button>`;
  $$('#fmBody .fm-work input').forEach(inp => inp.oninput = () => { fm.vals[+inp.dataset.i] = parseJa(inp.value); fmUpdate(); });
  $('#fmBack').onclick = () => { fm.cur = fm.toks.length; fmStep1(); };
  $('#sessActions').innerHTML = `<button class="btn tonal big ripple" id="btnFmCheck" disabled><span class="ms">fact_check</span>答え合わせ</button>`;
  $('#btnFmCheck').onclick = revealFermi;
  fmUpdate();
  setTimeout(() => $('#fmBody .fm-work input')?.focus({ preventScroll: true }), 60);
}
function fmUpdate() {
  const v = fmResult(), u = curQ.item.unit;
  $('#fmFormula').innerHTML = fm.toks.map((t, i) => fmTokHTML(t, i, true)).join('');
  $('#fmRes').innerHTML = isFinite(v) ? `＝ <b>${fmtBig(v)}</b>${esc(u)}` : '＝ ?';
  $('#btnFmCheck').disabled = !isFinite(v);
  fmSaveDraft();
}
/* ③ 答え合わせ */
function revealFermi() {
  if (answered || flipped) return;
  const x = curQ.item, v = fmResult();
  if (!isFinite(v)) return;
  flipped = true; buzz(8);
  delete SES.fmd;
  const r = v / x.ref, k = Math.max(r, 1 / r);
  const [cls, msg] = k <= 1.5 ? ['ok', 'ほぼぴったり！'] : k <= 3 ? ['ok', 'いい線！'] : k <= 10 ? ['mid', '桁はだいたい合っている'] : ['ng', '桁がずれた。どの数字がずれたか見てみよう'];
  const rTxt = r >= 1 ? `お手本の ${r.toFixed(1)}倍` : `お手本の ${(1 / r).toFixed(1)}分の1`;
  const formula = fm.toks.map(t => t.t === 'el' ? t.n : ` ${t.v} `).join('');
  const mine = `式：${formula}\n` + fm.toks.map((t, i) => t.t === 'el' ? `・${t.n}：${fmtBig(fm.vals[i])}${t.u}` : '').filter(Boolean).join('\n') + `\n答え：${fmtBig(v)}${x.unit}`;
  noteThink(`${x.q}\n${mine}`);
  $$('#fmBody input').forEach(i => i.readOnly = true);
  $('#fmBack')?.remove();
  const rows = fm.toks.map((t, i) => {
    if (t.t !== 'el') return '';
    const m = fmModelVal(x, t.n), a = fm.vals[i];
    const kk = m ? Math.max(a / m.v, m.v / a) : 1;
    return `<tr class="${m && kk > 2.5 ? 'off' : ''}"><td>${esc(t.n)}</td><td>${fmtBig(a)}</td><td>${m ? fmtBig(m.v) + esc(m.u) : '<span class="hint">—</span>'}</td></tr>`;
  }).join('');
  const models = x.splits.map(s => `<li><b>${esc(s.n)}</b><br>${s.f.map((f, j) => `${j ? (f[3] ? ' ÷ ' : ' × ') : ''}${esc(f[0])} ${fmtBig(f[1])}`).join('')} ＝ 約${fmtBig(fermiCalc(s.f.map(f => f[1]), s.f))}${esc(x.unit)}</li>`).join('');
  $('#explain').innerHTML = `<div class="explain">
    <div class="verdict ${cls === 'ng' ? 'ng' : 'ok'} ${cls}"><span class="ms">${cls === 'ng' ? 'error' : 'flag'}</span>${msg}<span class="v-time">${rTxt}</span></div>
    <div class="sec desc" style="margin-top:12px"><h4><span class="ms">flag</span>答えの目安</h4><p><b>${fmtBig(x.ref)}${esc(x.unit)}</b>　${esc(x.refNote)}</p></div>
    <div class="sec ov"><h4><span class="ms">compare_arrows</span>あなたの数字（お手本にも同じ要素があれば並べます）</h4><table class="fm-cmp"><tr><th></th><th>あなた</th><th>お手本</th></tr>${rows}</table></div>
    <div class="sec ov"><h4><span class="ms">alt_route</span>お手本の式（一例）</h4><ul class="fm-others">${models}</ul></div>
    <div class="sec desc"><h4><span class="ms">lightbulb</span>コツ</h4><p>${esc(x.tip)}</p></div>
    ${claudeBtnHTML()}</div>`;
  $('#btnClaude').onclick = () => openClaude(curQ.claude(mine));
  thinkGrade();
  setTimeout(() => { const q = $('#quiz'), ex = $('#explain .explain'); if (q && ex) q.scrollTo({ top: ex.getBoundingClientRect().top - q.getBoundingClientRect().top + q.scrollTop - 12, behavior: 'smooth' }); }, 200);
}

function renderThink(q) {
  hideStages('quiz');
  const qz = $('#quiz'); qz.scrollTop = 0;
  qz.innerHTML = `<div class="prompt"><div class="q-meta">${q.badges}</div>${q.prompt}</div>
    <textarea class="think-in" id="thinkIn" rows="7" placeholder="${esc(q.placeholder)}"></textarea>
    <div id="explain"></div>`;
  $('#sessActions').innerHTML = `<button class="btn tonal big ripple" id="btnThink"><span class="ms">visibility</span>お手本を見る</button>`;
  $('#btnThink').onclick = revealThink;
}
function revealThink() {
  if (answered || flipped) return;
  flipped = true; buzz(8);
  const mine = $('#thinkIn').value.trim();
  $('#thinkIn').readOnly = true;
  if (mine) noteThink(`${curQ.item.q}\n${mine}`);
  $('#explain').innerHTML = `<div class="explain">
    <div class="sec desc"><h4><span class="ms">lightbulb</span>${esc(curQ.modelTitle || 'お手本の一例')}</h4><p style="white-space:pre-wrap">${esc(curQ.model)}</p></div>
    <div class="sec ov"><h4><span class="ms">checklist</span>見直すポイント</h4><ul class="chk">${curQ.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
    ${claudeBtnHTML()}
    ${mine ? '' : '<p class="hint" style="margin-top:8px">書かなくても見られますが、一言でも書くと力がつきます。</p>'}</div>`;
  $('#btnClaude').onclick = () => openClaude(curQ.claude(mine));
  thinkGrade();
  setTimeout(() => { const q = $('#quiz'), ex = $('#explain .explain'); if (q && ex) q.scrollTo({ top: ex.getBoundingClientRect().top - q.getBoundingClientRect().top + q.scrollTop - 12, behavior: 'smooth' }); }, 200);
}

/* --- 電卓つきテンキー（財務諸表など） ---
   式をそのまま打てる。決定を押すと計算した結果を答えにする。 */
function calcPadHTML() {
  const k = (v, cls = '', lab = v) => `<button class="key ${cls} ripple" data-k="${v}">${lab}</button>`;
  return `<div class="keypad calc" id="keypad">
    ${k('C', 'fn')}${k('(', 'op')}${k(')', 'op')}${k('÷', 'op')}
    ${k('7')}${k('8')}${k('9')}${k('×', 'op')}
    ${k('4')}${k('5')}${k('6')}${k('−', 'op')}
    ${k('1')}${k('2')}${k('3')}${k('+', 'op')}
    ${k('0')}${k('.')}${k('bs', 'fn', '<span class="ms">backspace</span>')}
    <button class="key ok ripple" data-k="ok" style="grid-column:auto"><span class="ms">keyboard_return</span>決定</button></div>`;
}
// 四則と括弧だけを読む小さな計算機（eval は使わない）
function calcEval(src) {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  let i = 0;
  const peek = () => s[i];
  function num() {
    if (peek() === '(') { i++; const v = expr(); if (peek() === ')') i++; return v; }
    if (peek() === '-') { i++; return -num(); }
    const m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i)); if (!m) throw 0;
    i += m[0].length; return parseFloat(m[0]);
  }
  function term() { let v = num(); while (peek() === '*' || peek() === '/') { const o = s[i++]; const r = num(); v = o === '*' ? v * r : v / r; } return v; }
  function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; }
  const v = expr(); if (i < s.length || !isFinite(v)) throw 0; return v;
}
function calcShow() {
  const v = $('#numVal');
  if (!numBuf) { v.innerHTML = '式も打てます（例 174÷810×100）'; v.classList.add('ph'); return; }
  v.classList.remove('ph');
  let r = ''; try { const x = calcEval(numBuf.replace(/[+\-−×÷(]+$/, '')); if (/[+−×÷()]/.test(numBuf.slice(1))) r = `<span class="calc-res">= ${fmtN(Math.round(x * 1000) / 1000)}</span>`; } catch (e) { }
  v.innerHTML = `<span class="calc-expr">${esc(numBuf)}</span>${r}`;
}
function calcKey(k) {
  if (k === 'C') numBuf = '';
  else if (k === 'bs') numBuf = numBuf.slice(0, -1);
  else if (k === '-' ) numBuf += '−';
  else if (k === '*') numBuf += '×';
  else if (k === '/') numBuf += '÷';
  else if (numBuf.length < 40) numBuf += k;
  calcShow();
}
function numKey(k) {
  if (answered) { if (k === 'ok') nextQ(); return; }
  buzz(4);
  if (k === 'ok') return submitNumber();
  if (curQ.calc) return calcKey(k);
  if (k === 'bs') numBuf = numBuf.slice(0, -1);
  else if (k === '−' || k === '-') numBuf = numBuf.startsWith('-') ? numBuf.slice(1) : '-' + numBuf;
  else if (k === '.') { if (!numBuf.includes('.')) numBuf += numBuf.replace('-', '') ? '.' : '0.'; }
  else if (numBuf.replace(/[-.]/g, '').length < 12) numBuf += k;
  const v = $('#numVal');
  if (!numBuf) { v.textContent = '答えを入力'; v.classList.add('ph'); }
  else {
    v.classList.remove('ph');
    const [i, d] = numBuf.split('.');
    const neg = i.startsWith('-');
    const iv = i.replace('-', '');
    v.textContent = (neg ? '−' : '') + (iv ? Number(iv).toLocaleString('ja-JP') : '0') + (d !== undefined ? '.' + d : '');
  }
}
function submitNumber() {
  if (!numBuf || numBuf === '-') { $('#numDisp').classList.remove('shake'); void $('#numDisp').offsetWidth; $('#numDisp').classList.add('shake'); return; }
  let v;
  if (curQ.calc) {
    try { v = calcEval(numBuf); } catch (e) { $('#numDisp').classList.remove('shake'); void $('#numDisp').offsetWidth; $('#numDisp').classList.add('shake'); snack('式が正しくありません'); return; }
    v = Math.round(v * 1000) / 1000;
    $('#numVal').innerHTML = `<span class="calc-expr">${esc(numBuf)}</span><span class="calc-res">= ${fmtN(v)}</span>`;
  } else v = parseFloat(numBuf);
  stopTimer();
  const ok = Math.abs(v - curQ.answer) <= Math.max(curQ.tol, 1e-6);
  const sec = ((Date.now() - shownAt) / 1000).toFixed(1);
  $('#numDisp').classList.add(ok ? 'right' : 'wrong');
  $('#keypad').classList.add('done');
  buzz(ok ? 15 : [30, 40, 30]);
  showExplain(ok, `不正解（答え ${fmtN(curQ.answer)}${curQ.unit}）`, `<span class="v-time">${sec}秒</span>`);
  recordAnswer(ok ? 'good' : 'again');
  answered = true;
  const okBtn = $('#keypad [data-k="ok"]'); okBtn.innerHTML = '<span class="ms">arrow_forward</span>次へ';
}
addEventListener('keydown', e => {
  if (!SES || !$('#session').classList.contains('open') || $('#dialogScrim').classList.contains('open')) return;
  if (e.target.matches('input,textarea')) return;
  if (curQ?.type === 'number') {
    if (/^[0-9]$/.test(e.key)) numKey(e.key);
    else if (e.key === '.') numKey('.');
    else if (e.key === '-') numKey('-');
    else if (curQ.calc && /^[+*/()]$/.test(e.key)) numKey(e.key);
    else if (curQ.calc && e.key === 'Escape') numKey('C');
    else if (e.key === 'Backspace') numKey('bs');
    else if (e.key === 'Enter') numKey('ok');
    else return;
    e.preventDefault(); return;
  }
  if (curQ?.type === 'choice' && !answered && /^[1-4]$/.test(e.key)) { answerChoice(+e.key - 1); e.preventDefault(); return; }
  if (e.key === 'Enter' || e.key === ' ') {
    if (answered && $('#btnNext')) { nextQ(); e.preventDefault(); }
    else if (curQ?.type === 'flash' && !flipped) { reveal(); e.preventDefault(); }
    else if (curQ?.type === 'write' && !flipped) { revealWrite(); e.preventDefault(); }
  }
  if (flipped && !answered && (curQ?.type === 'flash' || curQ?.type === 'write')) {
    const g = { 1: 'again', 2: 'hard', 3: 'good' }[e.key]; if (g) gradeSelf(g);
  }
});

/* --- ポイント・コンボ --- */
function gainPts(g) {
  if (SES.pts == null) { SES.pts = 0; SES.combo = 0; SES.best = 0; }
  if (g === 'again') { SES.combo = 0; showCombo(); return; }
  SES.combo++; SES.best = Math.max(SES.best, SES.combo);
  const add = (g === 'hard' ? 5 : 10) + Math.min(SES.combo - 1, 5) * 2;
  SES.pts += add;
  flyPts(add); showCombo();
}
function showCombo() {
  $('#combo')?.remove();
  if (!SES || SES.combo < 3) return;
  const el = document.createElement('div'); el.id = 'combo'; el.className = 'combo';
  el.innerHTML = `<span class="ms">local_fire_department</span>${SES.combo}連続！`;
  $('#session').appendChild(el);
}
function flyPts(n) {
  const ref = $('#explain .verdict') || $('#numDisp') || $('#sessActions');
  const r = ref ? ref.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: innerHeight / 2 };
  const x = r.left + r.width / 2, y = r.top;
  const f = document.createElement('div'); f.className = 'pts-fly'; f.textContent = '+' + n;
  f.style.left = x + 'px'; f.style.top = y + 'px'; document.body.appendChild(f);
  setTimeout(() => f.remove(), 1100);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#5b4bdb', '#d63384', '#14a05a', '#ffb84d', '#ff4d6d'];
  for (let i = 0; i < 10; i++) {
    const b = document.createElement('div'); b.className = 'burst';
    const ang = Math.PI * 2 * i / 10, d = 40 + Math.random() * 30;
    b.style.left = x + 'px'; b.style.top = (y + 10) + 'px'; b.style.background = cols[i % cols.length];
    b.style.setProperty('--dx', Math.cos(ang) * d + 'px'); b.style.setProperty('--dy', Math.sin(ang) * d + 'px');
    document.body.appendChild(b); setTimeout(() => b.remove(), 800);
  }
}

/* --- 記録 --- */
function recordAnswer(g) {
  const e = curE(), m = MD.mod(SES.mod);
  const dt = Math.min(Date.now() - shownAt, 120000);
  if (SES.phase === 'main' && !SES.first[e.key]) {
    SES.first[e.key] = g;
    gainPts(g);
    if (m.kind === 'srs') { if (applyGrade(e.key, g)) SES.nw++; }
    else {
      m.record(e, g !== 'again');
      const t = e.item.t; const r = SES.ty[t] || (SES.ty[t] = [0, 0, 0]); r[0]++; if (g !== 'again') r[1]++; r[2] += dt;
    }
  }
  SES.ms += dt; SES.t = Date.now();
  if (g === 'again') SES.retry.push(e);
  save();
  showMark(g);
}
/** 答えたら画面の真ん中に大きく ○・△・× を出す */
function showMark(g) {
  $('#bigMark')?.remove();
  const el = document.createElement('div');
  el.id = 'bigMark'; el.className = 'big-mark ' + g;
  el.innerHTML = g === 'good'
    ? '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="36"/></svg>'
    : g === 'hard' ? '<svg viewBox="0 0 100 100"><path d="M50 14 L88 82 L12 82 Z"/></svg>'
    : '<svg viewBox="0 0 100 100"><path d="M20 20 L80 80 M80 20 L20 80"/></svg>';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
}
function nextQ() {
  stopTimer();
  SES.idx++;
  if (SES.idx >= SES.queue.length) {
    if (SES.retry.length) {
      SES.phase = 'retry'; SES.queue = shuffle(SES.retry); SES.retry = []; SES.idx = 0;
      save(); snack(`間違えた ${SES.queue.length}問 をもう一度`);
    } else { save(); return finishSession(); }
  }
  save(); showQ();
}

/* --- 3分モード：今日のメニューの科目から1問ずつ --- */
function startQuick() {
  const seen = new Set(), q = [];
  for (const t of activeTasks()) {
    if (seen.has(t.mod)) continue; seen.add(t.mod);
    const m = MD.mod(t.mod);
    // 思考トレーニングは3分に収まる4択に、財務諸表は計算問題にする
    const mode = t.mod === 'shikou' ? 'logic' : t.mod === 'zaimu' ? 'ratio' : t.mod === 'dokusho' ? 'kw' : t.mode;
    const one = m.kind === 'srs' ? buildDailySRS(m, mode, 1) : m.generate(mode, 1, t.filt || {}, { review: false });
    if (one[0]) q.push({ ...one[0], mod: t.mod, mode });
  }
  if (!q.length) { snack('出題できる問題がありません'); return; }
  startSession({ mod: q[0].mod, mode: q[0].mode, kind: 'quick', queue: q, mix: true });
}
function finishQuick() {
  const ses = SES, t = today();
  const qBefore = questsOn(t).filter(q => q.done).map(q => q.id);
  const lvBefore = levelInfo().lv;
  const wasDone = dayDone(t);
  const keyMod = {};
  for (const e of ses.queue) keyMod[e.key] = e;
  // 最初の問題の並びは retry で入れ替わるので、キーの先頭（科目名）で分ける
  const groups = {};
  for (const k of Object.keys(ses.first)) { const mod = k.split(':')[0]; (groups[mod] || (groups[mod] = [])).push(k); }
  const all = Object.keys(ses.first), n = all.length, ok = all.filter(k => ses.first[k] !== 'again').length;
  const isQuick = ses.kind === 'quick';
  let ptsSum = 0;
  const rows = [];
  let first = true;
  for (const [mod, keys] of Object.entries(groups)) {
    const m = MD.mod(mod); if (!m) continue;
    const okN = keys.filter(k => ses.first[k] !== 'again').length;
    const rec = { id: uid(), day: t, at: Date.now(), mod, mode: keyMod[keys[0]]?.mode || m.modes[0].id, kind: isQuick ? 'quick' : ses.kind, task: null, ...(isQuick ? { quick: true } : {}),
      n: keys.length, ok: okN, ms: Math.round(ses.ms * keys.length / Math.max(n, 1)), nw: 0, miss: keys.filter(k => ses.first[k] === 'again'),
      pts: Math.round((ses.pts || 0) * keys.length / Math.max(n, 1)), best: first ? (ses.best || 0) : 0 };
    if (mod === 'anzan' && Object.keys(ses.ty).length) rec.ty = ses.ty;
    if (first && ses.th?.length) rec.th = ses.th.slice(0, 20);
    if (isQuick && first && !wasDone) rec.pts += 30;
    first = false; ptsSum += rec.pts;
    S.ses.unshift(rec); S.sync.dirtyS[rec.id] = 1;
    rows.push(`<div class="term-row"><span class="st ${okN === keys.length ? 'm' : 'w'}"></span><span class="txt"><b>${esc(m.name)}</b><span>${okN}/${keys.length} 正解</span></span></div>`);
  }
  if (S.ses.length > 3000) S.ses.length = 3000;
  $('#combo')?.remove();
  S.active = null; SES = null; save(); Sync.soon(400);
  const lvAfter = levelInfo().lv, si = streakInfo();
  const pts = ptsSum;
  const pct = n ? Math.round(ok / n * 100) : 0;
  $('#resultWrap').innerHTML = !isQuick ? `
    <div class="res-badge"><span class="ms">replay</span></div>
    <h2 class="res-title">${pct >= 80 ? 'しっかり定着！' : '復習おつかれさま！'}</h2>
    <p class="res-sub">${esc(ses.label || '復習')}・${n}問</p>
    <p class="res-score"><span id="resPct">0</span><small>%</small></p>
    <div class="res-pts"><span class="ms">bolt</span>+${pts}pt</div>
    ${lvAfter > lvBefore ? `<div class="lvup">レベルアップ！ Lv${lvBefore} → Lv${lvAfter}</div>` : ''}
    ${questNewHTML(qBefore)}
    <div class="res-actions">
      <button class="btn filled ripple" id="resHome">閉じる</button>
    </div>
    <div class="res-list"><h3>科目ごと</h3><div class="set-group">${rows.join('')}</div></div>` : `
    <div class="res-badge gold"><span class="ms">timer</span></div>
    <h2 class="res-title">3分モード クリア！</h2>
    <p class="res-sub">${wasDone ? 'おかわり、えらい！' : '今日も連続記録がつながりました'}</p>
    <p class="res-score"><span id="resPct">0</span><small>%</small></p>
    <div class="res-pts"><span class="ms">bolt</span>+${pts}pt${wasDone ? '' : '（3分モードボーナス+30）'}</div>
    ${lvAfter > lvBefore ? `<div class="lvup">レベルアップ！ Lv${lvBefore} → Lv${lvAfter}</div>` : ''}
    ${questNewHTML(qBefore)}
    <div class="res-streak"><span class="ms">local_fire_department</span>${si.cur}日連続</div>
    <div class="res-actions">
      <button class="btn filled ripple" id="resHome">ホームへ</button>
      <button class="btn tonal ripple" id="resQuick"><span class="ms">replay</span>もう一度3分モード</button>
    </div>
    <div class="res-list"><h3>科目ごと</h3><div class="set-group">${rows.join('')}</div></div>`;
  hideLayer('session');
  openLayer('result');
  stack[stack.length - 1] = { id: 'result', close: () => { hideLayer('result'); renderCurrentTab(); } };
  countUp($('#resPct'), pct, 900);
  buzz([40, 60, 40]);
  confetti();
  $('#resHome').onclick = () => { closeLayers(1); renderCurrentTab(); };
  $('#resQuick')?.addEventListener('click', () => { closeLayers(1); startQuick(); });
}

/* --- クエスト --- */
function questNew(before) { return questsOn(today()).filter(q => q.done && !before.includes(q.id)); }
function questNewHTML(before) {
  const nw = questNew(before); if (!nw.length) return '';
  const all = questsOn(today()).every(q => q.done);
  return `<div class="quest-got"><span class="ms">military_tech</span><div><b>クエスト達成！</b>${nw.map(q => `<span>${esc(q.l)}　+${QUEST_PTS}pt</span>`).join('')}${all ? `<span>3つ全部クリア　+${QUEST_PTS}pt</span>` : ''}</div></div>`;
}
function questCardHTML() {
  const qs = questsOn(today()), d = qs.filter(q => q.done).length;
  return `<article class="card outlined quests">
    <div class="q-head"><span class="ms">flag</span><b>今日のクエスト</b><span class="q-count">${d}/3</span></div>
    ${qs.map(q => `<div class="quest ${q.done ? 'done' : ''}"><span class="ms">${q.done ? 'check_circle' : 'radio_button_unchecked'}</span>
      <div class="q-txt"><span>${esc(q.l)}</span><i class="tbar"><i style="width:${q.cur / q.g * 100}%"></i></i></div><small>${q.g > 1 ? `${q.cur}/${q.g}` : ''} +${QUEST_PTS}</small></div>`).join('')}
    <p class="q-foot">${d === 3 ? '全部クリア！ボーナス +' + QUEST_PTS + 'pt' : '3つ全部でボーナス +' + QUEST_PTS + 'pt'}</p>
  </article>`;
}

/* --- Obsidianの日記に記録 --- */
function diaryMD(day = today()) {
  const ss = S.ses.filter(s => s.day === day);
  if (!ss.length) return '';
  const n = sumBy(ss, s => s.n), ok = sumBy(ss, s => s.ok), ms = sumBy(ss, s => s.ms);
  const pts = ss.reduce((a, r) => a + sesPts(r), 0) + questBonus(questsOn(day, ss));
  const si = streakInfo(), qs = questsOn(day, ss);
  const byMod = {};
  for (const s of ss) { const k = modName(s.mod, s.mode); byMod[k] = (byMod[k] || 0) + s.n; }
  const lines = [
    '## 毎日ドリル', '',
    `- 今日のメニュー：${goalMetOn(day) ? '全部完了' : quickDone(day) ? '3分モードをクリア' : '途中まで'}／連続 ${si.cur}日`,
    `- 解いた数：${n}問・正解率 ${n ? Math.round(ok / n * 100) : 0}%・${Math.round(ms / 60000)}分・+${pts}pt（Lv${levelInfo().lv}）`,
    `- クエスト：${qs.filter(q => q.done).length}/3（${qs.map(q => (q.done ? '✓' : '・') + q.l).join('、')}）`,
    `- 内わけ：${Object.entries(byMod).map(([k, v]) => `${k} ${v}`).join('、')}`,
  ];
  const th = ss.flatMap(s => s.th || []);
  if (th.length) {
    lines.push('', '### 思考トレーニング・読書で書いたこと');
    for (const x of th.slice(0, 12)) {
      const [q, ...rest] = String(x.a).split('\n');
      lines.push(`- **${q.trim()}**`);
      for (const r of rest) if (r.trim()) lines.push(`  - ${r.trim()}`);
    }
  }
  return lines.join('\n') + '\n';
}
function sendDiary() {
  const day = today(), md = diaryMD(day);
  if (!md) { snack('今日の記録がまだありません'); return; }
  const go2 = () => {
    try { navigator.clipboard?.writeText(md); } catch (e) { }
    S.diaryAt = S.diaryAt || {}; S.diaryAt[day] = Date.now(); save();
    location.href = 'obsidian://new?vault=' + encodeURIComponent('atama') + '&file=' + encodeURIComponent('日記/' + day) + '&append=true&content=' + encodeURIComponent('\n' + md);
    setTimeout(() => snack('Obsidianに送りました。開かないときは、コピーした内容を日記に貼り付けてください'), 600);
  };
  if (S.diaryAt?.[day]) dialog({ icon: 'edit_note', title: 'もう一度記録しますか？', body: '今日はもう日記に送っています。もう一度送ると、日記に同じ見出しがもう1つ足されます。', actions: [{ l: 'やめる' }, { l: '送る', primary: true, fn: go2 }] });
  else go2();
}

/* --- 結果 --- */
function nextOpenTask(exceptId) { return activeTasks().find(t => t.id !== exceptId && taskDone(t) < t.n); }
function finishSession() {
  stopTimer();
  S.active = null; // 途中の分として二重に数えないように、先に外す
  if (SES.mix) return finishQuick();
  const qBefore = questsOn(today()).filter(q => q.done).map(q => q.id);
  const ses = SES, m = MD.mod(ses.mod);
  const firsts = Object.values(ses.first), n = firsts.length, ok = firsts.filter(g => g !== 'again').length;
  const missed = Object.keys(ses.first).filter(k => ses.first[k] === 'again');
  const t = today();
  const wasMet = dayStat(t).met;
  const lvBefore = levelInfo().lv;
  let rec = null;
  if (n) {
    rec = { id: ses.id, day: t, at: Date.now(), mod: ses.mod, mode: ses.mode, kind: ses.kind, task: ses.task, n, ok, ms: ses.ms, nw: ses.nw, miss: missed.slice(0, 60), pts: ses.pts != null ? ses.pts : ok * 10, best: ses.best || 0 };
    if (Object.keys(ses.ty).length) rec.ty = ses.ty;
    if (ses.th?.length) rec.th = ses.th.slice(0, 20);
    if (m.kind === 'gen') rec.missQ = ses.queue.filter(e => missed.includes(e.key)).slice(0, 30).map(e => e.item);
    S.ses.unshift(rec);
    if (!wasMet && dayStat(t).met) rec.allDone = true;
    if (S.ses.length > 3000) S.ses.length = 3000;
    S.sync.dirtyS[rec.id] = 1;
  }
  if (rec?.allDone) rec.pts += 50;
  $('#combo')?.remove();
  S.active = null; SES = null; save();
  Sync.soon(400);
  const lvAfter = levelInfo().lv;
  $('#sessBar').style.width = '100%';

  const si = streakInfo();
  const pct = n ? Math.round(ok / n * 100) : 0;
  const tm = Math.round(ses.ms / 1000);
  const allDone = rec?.allDone;
  const nextT = ses.kind === 'daily' ? nextOpenTask(ses.task) : null;
  const title = allDone ? '今日のメニュー完了！' : pct >= 80 ? 'すばらしい！' : pct >= 50 ? 'おつかれさま！' : 'よく頑張りました';
  const missRows = m.kind === 'srs'
    ? missed.map(k => ses.queue.find(e => e.key === k)).filter(Boolean).map(e => m.get(e.id)).filter(Boolean).map(it => rowHTML(m, it, m.key(it, ses.mode)))
    : (rec?.missQ || []).map(p => `<div class="term-row"><span class="st w"></span><span class="txt"><b>${esc(m.label(p))}</b><span>${esc(m.sub(p))}</span></span></div>`);
  $('#resultWrap').innerHTML = `
    <div class="res-badge ${allDone ? 'gold' : ''}"><span class="ms">${allDone ? 'emoji_events' : pct >= 80 ? 'military_tech' : 'task_alt'}</span></div>
    <h2 class="res-title">${title}</h2>
    <p class="res-sub">${esc(modName(ses.mod, ses.mode))}</p>
    <p class="res-score"><span id="resPct">0</span><small>%</small></p>
    ${rec ? `<div class="res-pts"><span class="ms">bolt</span>+${rec.pts}pt${rec.allDone ? '（完了ボーナス+50）' : ''}${rec.best >= 3 ? `・最大${rec.best}連続` : ''}</div>` : ''}
    ${lvAfter > lvBefore ? `<div class="lvup">レベルアップ！ Lv${lvBefore} → Lv${lvAfter}</div>` : ''}
    ${questNewHTML(qBefore)}
    ${si.todayDone && allDone ? `<div class="res-streak"><span class="ms">local_fire_department</span>${si.cur}日連続で達成</div>` : ''}
    <div class="res-grid">
      <div><b>${ok}<small style="font-size:13px">/${n}</small></b><span>正解</span></div>
      <div><b>${Math.floor(tm / 60)}:${pad(tm % 60)}</b><span>時間</span></div>
      <div><b>${m.kind === 'srs' ? ses.nw : n ? (tm / n).toFixed(1) : 0}</b><span>${m.kind === 'srs' ? 'はじめての問題' : '1問の平均秒'}</span></div>
    </div>
    <div class="res-actions">
      ${nextT ? `<button class="btn filled ripple" id="resNext"><span class="ms">skip_next</span>次へ：${esc(modName(nextT.mod, nextT.mode))} ${nextT.n - taskDone(nextT)}${MD.mod(nextT.mod).unit}</button>` : ''}
      <button class="btn ${nextT ? 'tonal' : 'filled'} ripple" id="resMore"><span class="ms">replay</span>同じ条件でもう一度</button>
      ${missed.length && m.kind === 'srs' ? `<button class="btn tonal ripple" id="resMissed"><span class="ms">heart_broken</span>間違えた ${missed.length}問 を復習</button>` : ''}
      <button class="btn text ripple" id="resHome">ホームへ</button>
    </div>
    ${missRows.length ? `<div class="res-list"><h3>間違えた問題</h3><div class="set-group">${missRows.join('')}</div></div>` : ''}`;
  hideLayer('session');
  openLayer('result');
  stack[stack.length - 1] = { id: 'result', close: () => { hideLayer('result'); renderCurrentTab(); } };
  countUp($('#resPct'), pct, 1000);
  buzz(allDone ? [40, 60, 40, 60, 80] : 20);
  if (allDone || pct === 100 || lvAfter > lvBefore || questNew(qBefore).length) confetti();

  $('#resHome').onclick = () => { closeLayers(1); go('home', true); };
  $('#resNext')?.addEventListener('click', async () => { await closeLayers(1); startTask(nextT); });
  $('#resMore').onclick = async () => {
    await closeLayers(1);
    if (ses.kind === 'daily') startTask(taskById(ses.task) || { mod: ses.mod, mode: ses.mode, n: ses.queue.length, id: ses.task });
    else if (m.kind === 'srs') startSession({ mod: ses.mod, mode: ses.mode, kind: ses.kind, queue: buildCustomSRS(m, ses.mode, S.study.count, ses.kind === 'weak' ? 'weak' : S.study.pick, ses.filt), filt: ses.filt });
    else startSession({ mod: ses.mod, mode: ses.mode, kind: ses.kind, queue: m.generate(ses.mode, S.study.count, ses.filt, { review: false }), filt: ses.filt });
  };
  $('#resMissed')?.addEventListener('click', async () => {
    await closeLayers(1);
    const q = missed.map(k => { const e = ses.queue.find(x => x.key === k); return e && { key: k, item: m.get(e.id) }; }).filter(Boolean);
    startSession({ mod: ses.mod, mode: ses.mode, kind: 'weak', queue: shuffle(q) });
  });
  $('#resultWrap').onclick = e => { const r = e.target.closest('.term-row[data-mod]'); if (r) openSheet(r.dataset.mod, r.dataset.id); };
}

/* 紙吹雪 */
function confetti() {
  if (reduced()) return;
  const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cs = getComputedStyle(document.documentElement);
  const cols = ['--md-primary', '--md-tertiary', '--md-success', '--md-error', '--md-secondary'].map(v => cs.getPropertyValue(v).trim()).concat(['#ffc107']);
  const Pp = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .32,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, s: 5 + Math.random() * 6,
    r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0], sh: Math.random() < .5,
  }));
  const t0 = performance.now();
  (function f(now) {
    const el = now - t0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of Pp) {
      p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      ctx.globalAlpha = Math.max(0, 1 - el / 2600);
      if (p.sh) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.s / 3, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    if (el < 2600) requestAnimationFrame(f); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* =========================================================
   記録
   ========================================================= */
let weakTab = null;
function renderStats() {
  const tt = totals(), si = streakInfo();
  const time = fmtTime(tt.ms);
  $('#statsSince').textContent = `${S.since.replace(/-/g, '/')} から ・ 学習した日 ${tt.days}日`;
  const t = today();
  // ヒートマップ（18週）
  const weeks = 18;
  const firstDay = addDays(t, -((weeks - 1) * 7 + parseD(t).getDay()));
  const byDay = {}; for (const s of S.ses) byDay[s.day] = (byDay[s.day] || 0) + s.n;
  const goal = activeTasks().reduce((a, x) => a + x.n, 0) || 30;
  let heat = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(firstDay, i);
    if (d > t) { heat += '<i class="void"></i>'; continue; }
    const v = byDay[d] || 0;
    const l = v === 0 ? '' : goalMetOn(d) ? 'l4' : v >= goal * .66 ? 'l3' : v >= goal * .33 ? 'l2' : 'l1';
    heat += `<i class="${l} ${d === t ? 'today' : ''}" title="${d}：${v}問" style="animation-delay:${i * 3}ms"></i>`;
  }
  // 14日の棒グラフ
  const days14 = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  const st14 = days14.map(d => dayStat(d));
  const max = Math.max(goal, ...st14.map(x => x.n), 1);
  const bars = days14.map((d, i) => {
    const x = st14[i];
    return `<div class="bar ${d === t ? 'today' : ''}"><div class="col" style="height:${x.n / max * 100}%;animation-delay:${i * 30}ms"><i style="height:${x.n ? x.ok / x.n * 100 : 0}%"></i></div><small>${parseD(d).getDate()}</small></div>`;
  }).join('');
  // 科目ごと
  const subj = MD.mods.map(m => {
    if (m.kind === 'srs') {
      const items = m.items();
      return m.modes.filter((md, i, arr) => arr.findIndex(x => m.key(items[0], x.id) === m.key(items[0], md.id)) === i).map(md => {
        const keys = items.map(it => m.key(it, md.id));
        const mast = keys.filter(k => statusK(k) === 'master').length, sn = keys.filter(seenK).length, due = keys.filter(k => dueK(k)).length;
        return `<div class="mastery-row"><div class="mastery-top"><b><span class="dot tone-${m.tone}"></span>${esc(modName(m.id, md.id))}</b><span>定着 ${mast}・学習中 ${sn - mast}・全 ${items.length}${due ? `・期限 ${due}` : ''}</span></div>
          <div class="stack"><i class="m" style="width:${mast / (items.length || 1) * 100}%"></i><i class="l" style="width:${(sn - mast) / items.length * 100}%"></i></div></div>`;
      }).join('');
    }
    const agg = {};
    for (const s of S.ses) if (s.mod === m.id && s.ty) for (const k in s.ty) { const a = agg[k] || (agg[k] = [0, 0, 0]); a[0] += s.ty[k][0]; a[1] += s.ty[k][1]; a[2] += s.ty[k][2]; }
    const rows = Object.entries(agg).sort((a, b) => b[1][0] - a[1][0]);
    return `<div class="mastery-row"><div class="mastery-top"><b><span class="dot tone-${m.tone}"></span>${esc(m.name)}</b><span>${rows.length ? '種類ごとの正答率と平均時間' : 'まだ記録がありません'}</span></div>
      ${rows.map(([k, a]) => `<div class="az-row"><span>${esc(m.types[k] || k)}</span><i class="az-bar"><i style="width:${a[1] / a[0] * 100}%"></i></i><b>${Math.round(a[1] / a[0] * 100)}%</b><small>${(a[2] / a[0] / 1000).toFixed(1)}秒</small></div>`).join('')}</div>`;
  }).join('');
  // 苦手
  const srsMods = MD.mods.filter(m => m.kind === 'srs');
  if (!weakTab || !MD.mod(weakTab)) weakTab = srsMods[0]?.id;
  const wm = MD.mod(weakTab);
  const wmode = wm.modes[0].id;
  const weakItems = wm.modes.flatMap(md => wm.items().map(it => ({ it, md: md.id, k: wm.key(it, md.id) })))
    .filter((x, i, arr) => arr.findIndex(y => y.k === x.k) === i)
    .filter(x => statusK(x.k) === 'weak' || (P(x.k)?.l > 0 && P(x.k)?.b < MASTER_BOX))
    .sort((a, b) => weakScoreK(b.k) - weakScoreK(a.k)).slice(0, 15);
  // 履歴
  const hist = S.ses.slice(0, 20).map(s => {
    const m = MD.mod(s.mod); const d = new Date(s.at);
    return `<div class="hist-item"><span class="lead tone-${m?.tone || 'sd'}"><span class="ms">${m?.icon || 'school'}</span></span>
      <div class="txt"><b>${esc(modName(s.mod, s.mode))}${s.kind === 'daily' ? '' : s.kind === 'weak' ? '（苦手）' : '（自由）'}</b><span>${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}・${s.n}問・${Math.round(s.ms / 1000)}秒</span></div>
      <span class="pct">${Math.round(s.ok / s.n * 100)}%</span></div>`;
  }).join('');

  $('#statsContent').innerHTML = `
    <div class="stat-tiles">
      <div class="stat-tile"><span class="ms">local_fire_department</span><b><span id="stStreak">0</span><small>日</small></b><span>連続（最長 ${si.best}日）</span></div>
      <div class="stat-tile"><span class="ms">task_alt</span><b><span id="stN">0</span><small>問</small></b><span>これまでに解いた数</span></div>
      <div class="stat-tile"><span class="ms">percent</span><b><span id="stAcc">0</span><small>%</small></b><span>全体の正答率</span></div>
      <div class="stat-tile"><span class="ms">schedule</span><b>${time.v}<small>${time.u}</small></b><span>学習時間</span></div>
    </div>
    <div class="panel"><h3><span class="ms">calendar_month</span>学習カレンダー</h3><div class="heat">${heat}</div>
      <div class="heat-legend">少<i style="background:var(--md-surface-container-highest)"></i><i class="l1" style="background:color-mix(in srgb,var(--md-primary) 30%,var(--md-surface-container-highest))"></i><i style="background:color-mix(in srgb,var(--md-primary) 55%,var(--md-surface-container-highest))"></i><i style="background:var(--md-primary)"></i>全部達成</div></div>
    <div class="panel"><h3><span class="ms">bar_chart</span>最近14日</h3><div class="bars">${bars}</div>
      <div class="legend"><span><i style="background:var(--md-primary)"></i>正解</span><span><i style="background:var(--md-secondary-container)"></i>不正解</span></div></div>
    <div class="panel"><h3><span class="ms">donut_large</span>科目ごとの進み具合</h3>${subj}
      <div class="legend"><span><i style="background:var(--md-primary)"></i>定着（7日以上あけて正解）</span><span><i style="background:var(--md-tertiary)"></i>学習中</span></div></div>
    <div class="panel"><h3><span class="ms">heart_broken</span>苦手</h3>
      <div class="chips scroll" id="weakTabs" style="padding-bottom:8px">${srsMods.map(m => `<button class="chip ripple" aria-pressed="${m.id === weakTab}" data-m="${m.id}"><span class="ms">check</span>${esc(m.short)}</button>`).join('')}</div>
      ${weakItems.length ? `<div class="set-group">${weakItems.map(x => rowHTML(wm, x.it, x.k, wm.modes.length > 1 ? MD.modeOf(wm.id, x.md).name : '')).join('')}</div>
      <button class="btn tonal ripple" id="btnWeak" style="width:100%;margin-top:12px"><span class="ms">replay</span>苦手を復習する</button>`
      : `<div class="empty"><span class="ms">sentiment_satisfied</span>今のところ苦手はありません</div>`}</div>
    <div class="panel"><h3><span class="ms">history</span>最近の学習</h3>${hist || '<div class="empty"><span class="ms">hourglass_empty</span>まだ記録がありません</div>'}</div>
    <div style="height:16px"></div>`;
  countUp($('#stStreak'), si.cur, 700); countUp($('#stN'), tt.n); countUp($('#stAcc'), tt.n ? Math.round(tt.ok / tt.n * 100) : 0);
  $('#weakTabs').onclick = e => { const b = e.target.closest('.chip'); if (b) { weakTab = b.dataset.m; renderStats(); } };
  $('#btnWeak')?.addEventListener('click', () => {
    const byMode = {};
    weakItems.forEach(x => (byMode[x.md] = byMode[x.md] || []).push({ key: x.k, item: x.it }));
    const md = Object.keys(byMode).sort((a, b) => byMode[b].length - byMode[a].length)[0] || wmode;
    startSession({ mod: wm.id, mode: md, kind: 'weak', queue: shuffle(byMode[md]) });
  });
  $('#statsContent').onclick = (e => { const r = e.target.closest('.term-row[data-mod]'); if (r) openSheet(r.dataset.mod, r.dataset.id); });
}
function rowHTML(m, it, key, extra = '') {
  const st = statusK(key);
  const cls = { new: '', learn: 'l', master: 'm', weak: 'w' }[st];
  return `<button class="term-row ripple" data-mod="${m.id}" data-id="${esc(it.id)}"><span class="st ${cls}"></span><span class="txt"><b>${esc(m.label(it))}${extra ? ` <small class="mode-tag">${esc(extra)}</small>` : ''}</b><span>${esc(m.sub(it))}</span></span><span class="ms trail">chevron_right</span></button>`;
}

/* =========================================================
   復習
   ========================================================= */
/** 科目・形式ごとの復習の集まり。同じ記録を共有する形式（英単語のカードと英→日など）は1つにまとめる */
function reviewGroups() {
  const t = today(), out = [];
  for (const m of MD.mods) {
    if (m.kind === 'srs') {
      if (!m.items().length) continue;
      const seenKeys = new Set();
      for (const md of m.modes) {
        const pool = entriesOf(m, md.id, m.pool(md.id, {})).filter(e => !seenKeys.has(e.key));
        if (!pool.length) continue;
        pool.forEach(e => seenKeys.add(e.key));
        const due = pool.filter(e => dueK(e.key, t));
        const weak = pool.filter(e => statusK(e.key) === 'weak');
        if (!pool.some(e => seenK(e.key))) continue;
        out.push({ m, mode: md.id, due, weak });
      }
      // 形式が1つにまとまる科目（用語など）は、科目名だけで出す
      const it0 = m.items()[0];
      if (new Set(m.modes.map(md => m.key(it0, md.id))).size === 1) out.filter(g => g.m === m).forEach(g => g.solo = true);
    } else if (m.reviewCount) {
      const n = m.reviewCount('mix');
      const due = n ? m.generate('mix', n, {}, { reviewOnly: true }) : [];
      out.push({ m, mode: 'mix', due, weak: [], gen: true });
    }
  }
  return out;
}
function updateRevBadge() {
  const b = $('#revBadge'); if (!b) return;
  const n = reviewGroups().reduce((a, g) => a + g.due.length, 0);
  b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
}
const REV_MAX = 30;
function startReview(groups, which, label) {
  const q = [];
  for (const g of groups) for (const e of (which === 'weak' ? g.weak : g.due)) q.push({ ...e, mod: g.m.id, mode: g.mode });
  if (!q.length) { snack(which === 'weak' ? '苦手な問題はありません' : '今日の復習はありません'); return; }
  // 期限の古いものから
  q.sort((x, y) => (P(x.key)?.due || '').localeCompare(P(y.key)?.due || ''));
  const queue = shuffle(q.slice(0, REV_MAX));
  if (q.length > REV_MAX) snack(`${q.length}問のうち、まず${REV_MAX}問を出します`);
  buzz(10);
  startSession({ mod: queue[0].mod, mode: queue[0].mode, kind: 'review', queue, mix: true, label });
}
/** 3分復習：今までの復習からランダムに8問。期限が来た問題を優先し、足りなければ前に解いた問題から */
const QREV_N = 8;
function startQuickReview() {
  const gs = reviewGroups();
  let pool = [];
  for (const g of gs) for (const e of g.due) pool.push({ ...e, mod: g.m.id, mode: g.mode });
  pool = shuffle(pool).slice(0, QREV_N);
  if (pool.length < QREV_N) {
    const used = new Set(pool.map(e => e.key)), more = [];
    for (const g of gs) {
      if (g.gen) continue;
      for (const e of entriesOf(g.m, g.mode, g.m.pool(g.mode, {}))) if (seenK(e.key) && !used.has(e.key)) more.push({ ...e, mod: g.m.id, mode: g.mode });
    }
    pool = pool.concat(shuffle(more).slice(0, QREV_N - pool.length));
  }
  if (!pool.length) { snack('まだ復習する問題がありません。先に今日のメニューを解こう'); return; }
  startSession({ mod: pool[0].mod, mode: pool[0].mode, kind: 'review', queue: shuffle(pool), mix: true, label: '3分復習' });
}
function renderReview() {
  const gs = reviewGroups();
  const dueN = gs.reduce((a, g) => a + g.due.length, 0), weakN = gs.reduce((a, g) => a + g.weak.length, 0);
  const rows = gs.filter(g => g.due.length || g.weak.length).map((g, i) => `
    <div class="set-item rev-row" data-i="${gs.indexOf(g)}">
      <span class="lead tone-${g.m.tone}"><span class="ms">${MD.modeOf(g.m.id, g.mode)?.icon || g.m.icon}</span></span>
      <div class="txt"><b>${esc(g.gen || g.solo ? g.m.name : modName(g.m.id, g.mode))}</b><span>${g.gen ? `間違えた問題 ${g.due.length}問` : `期限 ${g.due.length}・苦手 ${g.weak.length}`}</span></div>
      <div class="rev-btns">
        ${g.due.length ? `<button class="btn tonal small ripple" data-w="due">復習 ${g.due.length}</button>` : ''}
        ${g.weak.length ? `<button class="btn text small ripple" data-w="weak">苦手 ${g.weak.length}</button>` : ''}
      </div>
    </div>`).join('');
  // 最近まちがえた語（7日以内）
  const since = addDays(today(), -6), idx = new Map();
  for (const g of gs) if (!g.gen) for (const it of g.m.items()) idx.set(g.m.key(it, g.mode), { m: g.m, it, mode: g.mode });
  const seen = new Set(), recent = [];
  for (const r of S.ses) {
    if (r.day < since) break;
    for (const k of r.miss || []) { if (seen.has(k) || !idx.has(k)) continue; seen.add(k); recent.push(idx.get(k)); }
    if (recent.length >= 30) break;
  }
  $('#reviewContent').innerHTML = `
    <article class="card filled rev-hero">
      <div class="rev-nums">
        <div><b>${dueN}</b><span>今日の復習</span></div>
        <div><b>${weakN}</b><span>苦手な問題</span></div>
      </div>
      <div class="rev-actions">
        <button class="btn filled ripple" id="revAll" ${dueN ? '' : 'disabled'}><span class="ms">replay</span>まとめて復習${dueN ? `（${Math.min(dueN, REV_MAX)}問）` : ''}</button>
        <button class="btn tonal ripple" id="revWeak" ${weakN ? '' : 'disabled'}><span class="ms">fitness_center</span>苦手を練習</button>
      </div>
      <p class="hint" style="margin:8px 0 0">${dueN ? '全科目の、復習の日が来た問題をまぜて出します（1回最大' + REV_MAX + '問）。' : '今日の復習はおわっています。苦手な問題の練習はいつでもできます。'}</p>
    </article>
    <h2 class="section-title">科目ごと</h2>
    ${rows ? `<div class="set-group" id="revList">${rows}</div>` : '<p class="hint" style="margin:0 4px">まだ復習する問題はありません。今日のメニューを解くと、ここにたまっていきます。</p>'}
    ${recent.length ? `<h2 class="section-title">最近まちがえた語（7日以内）</h2><div class="set-group" id="revRecent">${recent.map(x => rowHTML(x.m, x.it, x.m.key(x.it, x.mode), x.m.modes.length > 1 ? MD.modeOf(x.m.id, x.mode)?.name : '')).join('')}</div>` : ''}
    <div class="fab-space"></div>`;
  $('#revAll').onclick = () => startReview(gs, 'due', 'まとめて復習');
  $('#revWeak').onclick = () => startReview(gs, 'weak', '苦手を練習');
  $('#revList')?.addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    const g = gs[+b.closest('.rev-row').dataset.i];
    startReview([g], b.dataset.w, b.dataset.w === 'weak' ? '苦手を練習' : '復習');
  });
  $('#revRecent')?.addEventListener('click', e => { const r = e.target.closest('.term-row[data-mod]'); if (r) openSheet(r.dataset.mod, r.dataset.id); });
  updateRevBadge();
}

/* =========================================================
   設定
   ========================================================= */
let authMode = 'in';
function renderSettings() {
  const sw = (id, on) => `<span class="switch" role="switch" aria-checked="${on}" id="${id}"></span>`;
  const acct = Sync.user
    ? `<div class="set-item"><span class="ms">account_circle</span><div class="txt"><b>${esc(Sync.user.email)}</b><span>${{ syncing: '同期中…', ok: '同期済み' + (S.sync.last ? `（${new Date(S.sync.last).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}）` : ''), error: '同期エラー：' + esc(Sync.err), offline: 'オフライン（つながったら同期します）' }[Sync.status] || ''}</span></div></div>
       <button class="set-item ripple" id="btnSyncNow"><span class="ms">sync</span><div class="txt"><b>今すぐ同期</b><span>スマホとPCの記録をそろえる</span></div></button>
       <button class="set-item ripple" id="btnLogout"><span class="ms">logout</span><div class="txt"><b>ログアウト</b><span>この端末の記録は残ります</span></div></button>`
    : `<div class="set-item col">
        <button class="btn outlined ripple g-btn" id="btnGoogle"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Googleでログイン</button>
        <div class="or-line"><span>またはメールで</span></div>
        <div class="seg-mini" id="authSeg"><button class="${authMode === 'in' ? 'on' : ''}" data-a="in">ログイン</button><button class="${authMode === 'up' ? 'on' : ''}" data-a="up">新しく登録</button></div>
        <label class="tf"><span>メールアドレス</span><input type="email" id="auEmail" autocomplete="email" value="${esc(S.sync.email || '')}"></label>
        <label class="tf"><span>パスワード${authMode === 'up' ? '（6文字以上）' : ''}</span><input type="password" id="auPass" autocomplete="${authMode === 'up' ? 'new-password' : 'current-password'}"></label>
        <button class="btn filled ripple" id="btnAuth"><span class="ms">${authMode === 'up' ? 'person_add' : 'login'}</span>${authMode === 'up' ? '登録する' : 'ログイン'}</button>
        ${authMode === 'in' ? '<button class="btn text small ripple" id="btnForgot">パスワードを忘れた</button>' : ''}
        <p class="hint" style="margin:0">ログインすると、記録がSupabaseに保存され、スマホとPCで同じ記録を使えます。記録は本人しか見られません。${Sync.status === 'offline' ? '<br>※今は通信できないため、ログインできません。' : ''}</p>
      </div>`;
  const tasks = S.set.tasks.map((t, i) => {
    const m = MD.mod(t.mod); if (!m) return '';
    const segF = (m.filters || []).filter(f => f.type === 'seg' && m.kind === 'gen');
    return `<div class="set-item task-edit ${t.on ? '' : 'off'}" data-i="${i}">
      <span class="lead tone-${m.tone}"><span class="ms">${MD.modeOf(t.mod, t.mode)?.icon || m.icon}</span></span>
      <div class="txt"><b>${esc(modName(t.mod, t.mode))}</b>
        <div class="mini-step"><button class="icon-btn tonal ripple" data-act="minus" aria-label="減らす"><span class="ms">remove</span></button><b>${t.n}</b><button class="icon-btn tonal ripple" data-act="plus" aria-label="増やす"><span class="ms">add</span></button><small>${m.unit}</small>
        ${segF.map(f => `<select data-act="filt" data-f="${f.id}" aria-label="${esc(f.label)}">${f.opts.map(o => `<option value="${o.v}" ${(t.filt?.[f.id] ?? f.def) == o.v ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`).join('')}</div></div>
      <div class="task-side">${sw('tsw' + i, t.on)}<div class="task-move"><button class="icon-btn ripple" data-act="up" aria-label="上へ" ${i === 0 ? 'disabled' : ''}><span class="ms">arrow_upward</span></button><button class="icon-btn ripple" data-act="down" aria-label="下へ" ${i === S.set.tasks.length - 1 ? 'disabled' : ''}><span class="ms">arrow_downward</span></button></div><button class="icon-btn ripple" data-act="del" aria-label="削除"><span class="ms">delete</span></button></div>
    </div>`;
  }).join('');
  $('#settingsContent').innerHTML = `
    <h2 class="section-title">アカウント・同期</h2><div class="set-group">${acct}</div>
    <h2 class="section-title">今日のメニュー</h2>
    <p class="hint" style="margin:-4px 4px 8px">毎日やる科目と問題数。全部終えた日が「連続日数」になります。矢印で並べかえると、ホームの順番も変わります。</p>
    <div class="set-group" id="taskList">${tasks}
      <button class="set-item ripple" id="btnAddTask"><span class="ms">add_circle</span><div class="txt"><b>メニューを追加</b><span>科目と形式を選ぶ</span></div></button></div>
    <h2 class="section-title">見た目</h2>
    <div class="set-group">
      <div class="set-item col"><div class="txt"><b>テーマカラー</b></div><div class="swatches" id="swatches">${Object.entries(window.THEMES).map(([k, th]) => `<button class="swatch ${S.set.theme === k ? 'on' : ''}" data-k="${k}" aria-label="${k}"><i style="background:${th.light.primary}"></i><i style="background:${th.light['secondary-container']}"></i><i style="background:${th.light['tertiary-container']}"></i></button>`).join('')}</div></div>
      <div class="set-item col"><div class="txt"><b>ダークモード</b></div><div class="segmented" id="segDark"></div></div>
    </div>
    <h2 class="section-title">学習</h2>
    <div class="set-group">
      <button class="set-item ripple" data-sw="speak"><span class="ms">record_voice_over</span><div class="txt"><b>英単語を自動で読み上げ</b><span>問題を出したときに発音を流す</span></div>${sw('swSpeak', S.set.speak)}</button>
      <button class="set-item ripple" data-sw="haptics"><span class="ms">vibration</span><div class="txt"><b>振動</b><span>正解・不正解で端末を振動させる（Android）</span></div>${sw('swHap', S.set.haptics)}</button>
    </div>
    <h2 class="section-title">データ</h2>
    <div class="set-group">
      <button class="set-item ripple" id="btnExport"><span class="ms">download</span><div class="txt"><b>記録を書き出す</b><span>JSONファイルで保存</span></div></button>
      <label class="set-item ripple" style="cursor:pointer"><span class="ms">upload</span><div class="txt"><b>記録を読み込む</b><span>書き出したJSONから戻す（前の「用語ドリル」の記録も可）</span></div><input type="file" id="fileImport" accept="application/json,.json" hidden></label>
      <button class="set-item ripple danger" id="btnReset"><span class="ms">delete_forever</span><div class="txt"><b>この端末の記録を消す</b><span>ログイン中ならSupabaseの記録は残ります</span></div></button>
    </div>
    <p class="hint" style="text-align:center;margin:24px 0">毎日ドリル v${VERSION}・漢字 ${MD.mod('kanji').items().length}・英単語 ${MD.mod('eigo').items().length}・用語 ${MD.mod('yougo').items().length}・略語 ${MD.mod('ryakugo').items().length}</p>`;

  if (Sync.user) {
    $('#btnSyncNow').onclick = () => { buzz(6); Sync.run(true); };
    $('#btnLogout').onclick = () => dialog({ icon: 'logout', title: 'ログアウトしますか？', body: 'この端末の記録は残ります。もう一度ログインすれば同期が再開します。', actions: [{ l: 'やめる' }, { l: 'ログアウト', primary: true, fn: () => Sync.signOut() }] });
  } else {
    $('#btnGoogle').onclick = async () => {
      buzz(6);
      try { await Sync.signInGoogle(); }
      catch (e) { snack('エラー：' + (e.message || e)); }
    };
    $('#btnForgot')?.addEventListener('click', async () => {
      const email = $('#auEmail').value.trim();
      if (!email) { snack('先にメールアドレスを入れてください'); return; }
      try {
        await Sync.resetPassword(email);
        dialog({ icon: 'mark_email_unread', title: '再設定のメールを送りました', body: `${esc(email)} に届いたメールのリンクを押すと、このアプリが開いて新しいパスワードを決められます。届かないときは迷惑メールも見てください。`, actions: [{ l: 'OK', primary: true }] });
      } catch (e) { snack(/rate|seconds/i.test(String(e.message)) ? '少し時間をおいてから、もう一度押してください' : 'エラー：' + (e.message || e)); }
    });
    $('#authSeg').onclick = e => { const b = e.target.closest('[data-a]'); if (b) { authMode = b.dataset.a; renderSettings(); } };
    $('#btnAuth').onclick = async () => {
      const email = $('#auEmail').value.trim(), pw = $('#auPass').value;
      if (!email || !pw) { snack('メールアドレスとパスワードを入れてください'); return; }
      const btn = $('#btnAuth'); btn.disabled = true;
      try {
        if (authMode === 'up') {
          const r = await Sync.signUp(email, pw);
          if (r === 'exists') dialog({ icon: 'person', title: 'このメールアドレスは登録済みです', body: `${esc(email)} はすでに登録されています（ほかのアプリで作ったアカウントも同じです）。ほかのアプリでGoogleを使って入っていた場合は、上の「Googleでログイン」を押してください。パスワードで登録していた場合は「ログイン」から入れます。`, actions: [{ l: 'OK', primary: true, fn: () => { authMode = 'in'; renderSettings(); } }] });
          else if (r === 'confirm') dialog({ icon: 'mark_email_unread', title: '確認メールを送りました', body: `${esc(email)} に届いたメールのリンクを押してから、「ログイン」してください。`, actions: [{ l: 'OK', primary: true, fn: () => { authMode = 'in'; renderSettings(); } }] });
          else snack('登録してログインしました');
        } else { await Sync.signIn(email, pw); snack('ログインしました。記録を同期します'); }
      } catch (e) {
        const msg = String(e.message || e);
        snack(/Invalid login/i.test(msg) ? 'メールアドレスかパスワードが違います' : /not confirmed/i.test(msg) ? 'メールの確認がまだです。届いたメールのリンクを押してください' : /already registered/i.test(msg) ? 'このメールアドレスは登録済みです。ログインしてください' : 'エラー：' + msg);
      } finally { if ($('#btnAuth')) $('#btnAuth').disabled = false; }
    };
  }
  $('#taskList').onclick = e => {
    const row = e.target.closest('.task-edit');
    if (row) {
      const t = S.set.tasks[+row.dataset.i];
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'minus') { t.n = Math.max(1, t.n - (t.n > 20 ? 5 : 1)); }
      else if (act === 'plus') { t.n = Math.min(200, t.n + (t.n >= 20 ? 5 : 1)); }
      else if (act === 'del') { S.set.tasks.splice(+row.dataset.i, 1); }
      else if (act === 'up' || act === 'down') {
        const i = +row.dataset.i, j = act === 'up' ? i - 1 : i + 1;
        if (j < 0 || j >= S.set.tasks.length) return;
        [S.set.tasks[i], S.set.tasks[j]] = [S.set.tasks[j], S.set.tasks[i]];
        buzz(4); touchSettings(); renderSettings();
        $(`.task-edit[data-i="${j}"]`)?.scrollIntoView({ block: 'nearest' });
        return;
      }
      else if (e.target.closest('.switch')) { t.on = !t.on; }
      else return;
      buzz(4); touchSettings(); renderSettings();
    }
    if (e.target.closest('#btnAddTask')) addTaskDialog();
  };
  $('#taskList').onchange = e => {
    const s = e.target.closest('select[data-act="filt"]'); if (!s) return;
    const t = S.set.tasks[+s.closest('.task-edit').dataset.i];
    t.filt = { ...(t.filt || {}), [s.dataset.f]: +s.value }; touchSettings();
  };
  $('#swatches').onclick = e => { const b = e.target.closest('.swatch'); if (!b) return; buzz(6); S.set.theme = b.dataset.k; touchSettings(); applyTheme(); renderSettings(); };
  segmented($('#segDark'), [{ v: 'system', l: '端末に合わせる' }, { v: 'light', l: 'ライト' }, { v: 'dark', l: 'ダーク' }], S.set.dark, v => { S.set.dark = v; touchSettings(); applyTheme(); renderSettings(); });
  $$('[data-sw]').forEach(b => b.onclick = () => { const k = b.dataset.sw; S.set[k] = !S.set[k]; buzz(6); touchSettings(); renderSettings(); });
  $('#btnExport').onclick = exportData;
  $('#fileImport').onchange = importData;
  $('#btnReset').onclick = () => dialog({
    icon: 'delete_forever', title: 'この端末の記録を消しますか？', body: Sync.user ? 'この端末の記録を消して、Supabaseから取り込み直します。' : '学習記録がすべて消えます。元に戻せません。',
    actions: [{ l: 'やめる' }, { l: '消す', primary: true, fn: () => { const set = S.set; const email = S.sync.email; S = structuredClone(DEFAULT); S.since = today(); S.set = set; S.sync.email = email; save(); Sync.run(true); snack('記録を消しました'); renderSettings(); } }],
  });
}
function addTaskDialog() {
  const opts = MD.mods.flatMap(m => m.modes.map(md => ({ mod: m.id, mode: md.id, l: modName(m.id, md.id), icon: md.icon, tone: m.tone })));
  dialog({
    icon: 'playlist_add', title: 'メニューを追加',
    body: `<div class="pick-list">${opts.map((o, i) => `<button class="list-item ripple" data-i="${i}"><span class="lead tone-${o.tone}"><span class="ms">${o.icon}</span></span><span class="txt"><b>${esc(o.l)}</b></span></button>`).join('')}</div>`,
    raw: true,
    actions: [{ l: 'やめる' }],
    onBody: el => el.onclick = e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      const o = opts[+b.dataset.i];
      S.set.tasks.push({ id: o.mod + '-' + o.mode + '-' + uid().slice(-4), mod: o.mod, mode: o.mode, n: 10, on: true });
      touchSettings(); closeDialog(); renderSettings();
    },
  });
}
function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'mainichi-drill', v: 1, at: new Date().toISOString(), p: S.p, ses: S.ses, set: S.set, since: S.since })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mainichi-drill-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importData(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    let d = JSON.parse(await f.text());
    // 前の「用語ドリル」の書き出しファイルも読み込める
    if (d.app === 'yougo-drill' || (d.data && d.data.cards)) {
      const o = d.data || d; const p = {}, ses = [];
      for (const name in o.cards || {}) { const c = o.cards[name]; if (c && c.s) p['yougo:' + name] = { b: c.b || 0, due: c.due || null, s: c.s, c: c.c || 0, l: c.l || 0, last: c.last || 0, u: c.last || Date.now() }; }
      for (const day in o.days || {}) { const x = o.days[day]; if (x && x.n) ses.push({ id: 'yougo-old-' + day, day, at: parseD(day).getTime() + 43200000, mod: 'yougo', mode: 'flash', kind: 'free', n: x.n, ok: x.ok || 0, ms: x.ms || 0, nw: x.nw || 0, miss: [] }); }
      const first = Object.keys(o.days || {}).sort()[0];
      d = { app: 'mainichi-drill', p, ses, since: first };
    }
    if (d.app !== 'mainichi-drill') throw new Error('形式が違います');
    for (const k in d.p) { if (!S.p[k] || (d.p[k].u || 0) > (S.p[k].u || 0)) { S.p[k] = d.p[k]; S.sync.dirtyP[k] = 1; } }
    const have = new Set(S.ses.map(s => s.id));
    for (const s of d.ses) if (!have.has(s.id)) { S.ses.push(s); S.sync.dirtyS[s.id] = 1; }
    S.ses.sort((a, b) => b.at - a.at);
    if (d.since && d.since < S.since) S.since = d.since;
    save(); Sync.soon(300); snack('記録を読み込みました'); renderSettings();
  } catch (err) { snack('読み込めませんでした：' + err.message); }
  e.target.value = '';
}

/* =========================================================
   ダイアログ・シート・検索
   ========================================================= */
let dialogOpen = false;
function dialog({ icon, title, body, actions, raw, onBody, stack }) {
  const d = $('#dialog');
  d.innerHTML = `${icon ? `<span class="ms d-icon">${icon}</span>` : ''}<h2>${esc(title)}</h2><div class="d-body">${raw ? body : `<p>${body}</p>`}</div>
    <div class="d-acts ${stack ? 'd-stack' : ''}">${actions.map((a, i) => `<button class="btn ${a.primary ? 'filled' : 'text'} ripple" data-i="${i}">${esc(a.l)}</button>`).join('')}</div>`;
  $('#dialogScrim').classList.add('open'); dialogOpen = true;
  onBody && onBody($('.d-body', d));
  d.querySelector('.d-acts').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const a = actions[+b.dataset.i]; closeDialog(); a.fn && a.fn(); };
}
function closeDialog() { $('#dialogScrim').classList.remove('open'); dialogOpen = false; }
$('#dialogScrim').addEventListener('click', e => { if (e.target.id === 'dialogScrim') closeDialog(); });

function openSheet(mid, id) {
  const m = MD.mod(mid), it = m?.get?.(id); if (!it) return;
  const stats = m.modes.map(md => ({ md, k: m.key(it, md.id) })).filter((x, i, a) => a.findIndex(y => y.k === x.k) === i).map(({ md, k }) => {
    const s = P(k); const lbl = { new: '未学習', learn: '学習中', master: '定着', weak: '苦手' }[statusK(k)];
    return `<span class="badge ${statusK(k) === 'master' ? 'ok' : statusK(k) === 'weak' ? 'err' : ''}">${m.modes.length > 1 ? esc(md.name) + '：' : ''}${lbl}${s?.s ? `・${s.c}/${s.s}正解${s.due ? `・次 ${s.due.slice(5).replace('-', '/')}` : ''}` : ''}</span>`;
  }).join('');
  $('#sheetBody').innerHTML = `${m.detail(it)}<div class="sheet-stat">${stats}</div>`;
  $('#sheetScrim').classList.add('open');
  pushLayer('sheet', () => $('#sheetScrim').classList.remove('open'));
}
$('#sheetScrim').addEventListener('click', e => { if (e.target.id === 'sheetScrim') closeLayers(1); });
(() => { // シートを下に引いて閉じる
  let y0 = null, dy = 0; const sh = $('#sheet');
  $('#sheetHandle').addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; sh.classList.add('dragging'); $('#sheetHandle').setPointerCapture(e.pointerId); });
  $('#sheetHandle').addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 === null) return; y0 = null; sh.classList.remove('dragging'); sh.style.transform = ''; if (dy > 100) closeLayers(1); };
  $('#sheetHandle').addEventListener('pointerup', end); $('#sheetHandle').addEventListener('pointercancel', end);
})();

let libFilter = 'all', libTimer;
function openLibrary() {
  openLayer('library'); pushLayer('library', () => hideLayer('library'));
  renderLibFilters(); renderLibrary(); setTimeout(() => $('#libQuery').focus(), 300);
}
$('#btnHomeSearch').onclick = openLibrary;
$('#btnLibBack').onclick = () => closeLayers(1);
$('#btnLibClear').onclick = () => { $('#libQuery').value = ''; renderLibrary(); $('#libQuery').focus(); };
$('#libQuery').oninput = () => { clearTimeout(libTimer); libTimer = setTimeout(renderLibrary, 120); };
function renderLibFilters() {
  const f = [{ v: 'all', l: 'すべて' }, ...MD.mods.filter(m => m.kind === 'srs').map(m => ({ v: m.id, l: m.short })), { v: 'weak', l: '苦手' }, { v: 'due', l: '復習期限' }];
  $('#libFilters').innerHTML = f.map(x => `<button class="chip ripple" aria-pressed="${libFilter === x.v}" data-v="${x.v}"><span class="ms">check</span>${esc(x.l)}</button>`).join('');
  $('#libFilters').onclick = e => { const b = e.target.closest('.chip'); if (b) { libFilter = b.dataset.v; renderLibFilters(); renderLibrary(); } };
}
function renderLibrary() {
  const q = $('#libQuery').value.trim().toLowerCase();
  let html = '', total = 0;
  for (const m of MD.mods.filter(m => m.kind === 'srs')) {
    if (libFilter !== 'all' && libFilter !== 'weak' && libFilter !== 'due' && libFilter !== m.id) continue;
    let items = m.items();
    if (q) items = items.filter(it => m.search(it, q));
    const k0 = it => m.key(it, m.modes[0].id);
    const keysOf = it => m.modes.map(md => m.key(it, md.id));
    if (libFilter === 'weak') items = items.filter(it => keysOf(it).some(k => statusK(k) === 'weak'));
    if (libFilter === 'due') items = items.filter(it => keysOf(it).some(k => dueK(k)));
    if (!items.length) continue;
    total += items.length;
    const shown = items.slice(0, 150);
    html += `<div class="lib-group"><h3>${esc(m.name)}（${items.length}）</h3><div class="set-group">${shown.map(it => rowHTML(m, it, k0(it))).join('')}</div>${items.length > 150 ? `<p class="lib-count">ほか ${items.length - 150}件（検索で絞り込めます）</p>` : ''}</div>`;
  }
  $('#libList').innerHTML = total ? html : '<div class="empty"><span class="ms">search_off</span>見つかりませんでした</div>';
}
$('#libList').addEventListener('click', e => { const r = e.target.closest('.term-row[data-mod]'); if (r) openSheet(r.dataset.mod, r.dataset.id); });

/* =========================================================
   起動
   ========================================================= */
applyTheme();
document.fonts?.load('24px "Material Symbols Rounded"').then(() => document.documentElement.classList.add('icons-ok')).catch(() => document.documentElement.classList.add('icons-ok'));
setTimeout(() => document.documentElement.classList.add('icons-ok'), 2500);
go('home', true);
Sync.init();
if (S.active && (S.active.day || today()) === today() && Date.now() - (S.active.t || 0) < 3 * 3600e3 && !new URLSearchParams(location.search).get('start')) setTimeout(resumeSession, 150);
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadCtl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => { /* なし */ });
  let reloaded = false;
  // 新しい版が入ったら、出題中でなければ読み込み直す
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !reloaded && !SES) { reloaded = true; location.reload(); } });
}
// 日付が変わったらホームを描き直す
let lastDay = today();
setInterval(() => { if (today() !== lastDay) { lastDay = today(); if (!$('.layer.open')) renderCurrentTab(); } }, 60000);
// ホーム画面のショートカット
if (new URLSearchParams(location.search).get('start') === 'daily') { const t = nextOpenTask(); if (t) setTimeout(() => startTask(t), 300); }
