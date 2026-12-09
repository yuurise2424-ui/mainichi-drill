/* =========================================================
   毎日ドリル — 土台（状態・間隔反復・科目の登録・同期）
   - 問題データはアプリ内のファイル（data/*.js）に持つ
   - 学習記録はブラウザ内に保存し、ログイン中は Supabase と同期する
   ========================================================= */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fmtN = n => Number(n).toLocaleString('ja-JP', { maximumFractionDigits: 4 });

/* ---------------- 日付 ---------------- */
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 86400000);
const WD = ['日', '月', '火', '水', '木', '金', '土'];

/* ---------------- 科目の登録 ----------------
   科目は modules/*.js で MD.register({...}) する。
   新しい科目（例：財務諸表）は、ファイルを1つ足して index.html に読み込むだけで増やせる。
   kind: 'srs'（決まった問題を間隔反復）／'gen'（問題を自動で作る）            */
const MD = {
  mods: [],
  byId: {},
  register(m) { this.mods.push(m); this.byId[m.id] = m; },
  mod(id) { return this.byId[id]; },
  modeOf(mid, mode) { const m = this.byId[mid]; return m && m.modes.find(x => x.id === mode); },
};

/* ---------------- 状態 ---------------- */
const KEY = 'mainichi-drill-v1';
const DEFAULT_TASKS = [
  { id: 'k-read', mod: 'kanji', mode: 'read', n: 15, on: true },
  { id: 'k-write', mod: 'kanji', mode: 'write', n: 10, on: true },
  { id: 'e-word', mod: 'eigo', mode: 'en2ja', n: 15, on: true },
  { id: 'a-mix', mod: 'anzan', mode: 'mix', n: 10, on: true },
  { id: 'y-card', mod: 'yougo', mode: 'flash', n: 10, on: true },
  { id: 'r-ab', mod: 'ryakugo', mode: 'ab2ja', n: 10, on: true },
  { id: 'z-mix', mod: 'zaimu', mode: 'mix', n: 3, on: true },
  { id: 's-mix', mod: 'shikou', mode: 'mix', n: 2, on: true },
  { id: 'b-def', mod: 'dokusho', mode: 'def', n: 5, on: true },
];
const DEFAULT = {
  v: 1,
  p: {},              // 問題ごとの記録 { key: {b,due,s,c,l,last,u,q?} }
  ses: [],            // 学習セッションの記録
  set: { theme: 'pop', dark: 'light', haptics: true, speak: true, tasks: DEFAULT_TASKS, u: 0 },
  study: { mod: 'kanji', mode: 'read', count: 10, pick: 'auto', filt: {} },
  sync: { dirtyP: {}, dirtyS: {}, dirtySet: false, last: 0, email: '' },
  active: null,
  since: null,
};
function merge(base, o) {
  for (const k in o) {
    if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], o[k]);
    else base[k] = o[k];
  }
  return base;
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return merge(structuredClone(DEFAULT), JSON.parse(raw)); } catch (e) { /* 使えない環境 */ }
  const s = structuredClone(DEFAULT); s.since = today(); return s;
}
let S = load();
if (!S.since) S.since = today();
// v1.1: 白ベースのポップなテーマへ一度だけ切り替える
if (!S.popV) {
  S.popV = 1; S.set.theme = 'pop'; S.set.dark = 'light';
  for (const d of DEFAULT_TASKS) if (!S.set.tasks.some(t => t.id === d.id)) S.set.tasks.push(structuredClone(d));
  S.set.u = Date.now(); if (S.sync) S.sync.dirtySet = true;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}
// v1.2: 思考トレーニングと読書カードをメニューに足す
if ((S.taskV || 0) < 2) {
  S.taskV = 2;
  for (const d of DEFAULT_TASKS) if (!S.set.tasks.some(t => t.id === d.id)) S.set.tasks.push(structuredClone(d));
  S.set.u = Date.now(); if (S.sync) S.sync.dirtySet = true;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}

/* ---------------- 今日のクエスト ----------------
   日付ごとに3つ選ぶ（同じ日なら、どの端末でも同じ3つ）。達成すると1つ30pt、3つ全部でさらに30pt。
   達成はその日の記録から計算するので、保存しなくても同期される。 */
const sumBy = (ss, f) => ss.reduce((a, s) => a + (f(s) || 0), 0);
const QUESTS = [
  { id: 'n30', l: '合計30問を解く', g: 30, v: ss => sumBy(ss, s => s.n) },
  { id: 'combo5', l: '5問続けて正解する', g: 5, v: ss => Math.max(0, ...ss.map(s => s.best || 0)) },
  { id: 'think1', l: '思考トレーニングを1問', g: 1, v: ss => sumBy(ss.filter(s => s.mod === 'shikou'), s => s.n) },
  { id: 'zaimu3', l: '財務諸表を3問', g: 3, v: ss => sumBy(ss.filter(s => s.mod === 'zaimu'), s => s.n) },
  { id: 'anzan10', l: '暗算で10問正解', g: 10, v: ss => sumBy(ss.filter(s => s.mod === 'anzan'), s => s.ok) },
  { id: 'new10', l: '新しい問題を10問', g: 10, v: ss => sumBy(ss, s => s.nw) },
  { id: 'acc90', l: '10問以上を正解率90%でクリア', g: 1, v: ss => ss.some(s => s.n >= 10 && s.ok / s.n >= 0.9) ? 1 : 0 },
  { id: 'quick', l: '3分モードをクリア', g: 1, v: ss => ss.some(s => s.quick) ? 1 : 0 },
  { id: 'all', l: '今日のメニューを全部終える', g: 1, v: (ss, day) => goalMetOn(day) ? 1 : 0 },
  { id: 'eigo20', l: '英単語を20問', g: 20, v: ss => sumBy(ss.filter(s => s.mod === 'eigo'), s => s.n) },
  { id: 'kanjiw', l: '漢字の書きを10問', g: 10, v: ss => sumBy(ss.filter(s => s.mod === 'kanji' && s.mode === 'write'), s => s.n) },
  { id: 'ryaku10', l: '略語で10問正解', g: 10, v: ss => sumBy(ss.filter(s => s.mod === 'ryakugo'), s => s.ok) },
  { id: 'yougo15', l: '資格用語を15問', g: 15, v: ss => sumBy(ss.filter(s => s.mod === 'yougo'), s => s.n) },
  { id: 'books5', l: '読書カードを5枚', g: 5, v: ss => sumBy(ss.filter(s => s.mod === 'dokusho'), s => s.n), need: () => MD.mod('dokusho')?.items().length },
];
const QUEST_PTS = 30;
function seedRand(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
function questsOn(day, ss = S.ses.filter(s => s.day === day)) {
  const r = seedRand('quest:' + day);
  const order = QUESTS.map(q => [r(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return order.filter(q => !q.need || q.need()).slice(0, 3).map(q => { const cur = Math.min(q.v(ss, day), q.g); return { id: q.id, l: q.l, g: q.g, cur, done: cur >= q.g }; });
}
function questBonus(qs) { const d = qs.filter(q => q.done).length; return d * QUEST_PTS + (d === 3 ? QUEST_PTS : 0); }

/* ---------------- ポイントとレベル ---------------- */
const sesPts = r => r.pts != null ? r.pts : (r.ok || 0) * 10;
function xpTotal() {
  const byDay = {};
  for (const r of S.ses) (byDay[r.day] || (byDay[r.day] = [])).push(r);
  let xp = 0;
  for (const [day, ss] of Object.entries(byDay)) xp += ss.reduce((a, r) => a + sesPts(r), 0) + questBonus(questsOn(day, ss));
  return xp;
}
function xpToday() { const t = today(), ss = S.ses.filter(r => r.day === t); return ss.reduce((a, r) => a + sesPts(r), 0) + questBonus(questsOn(t, ss)); }
// レベルnからn+1に必要なポイント = 100 + 50×(n-1)
function levelInfo(xp = xpTotal()) {
  let lv = 1, need = 100, rest = xp;
  while (rest >= need) { rest -= need; lv++; need = 100 + 50 * (lv - 1); }
  return { lv, cur: rest, need, pct: rest / need };
}
let saveFailed = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; }
  catch (e) { if (!saveFailed) { saveFailed = true; window.snack && snack('記録を保存できませんでした（容量不足の可能性）'); } }
}
function touchSettings() { S.set.u = Date.now(); S.sync.dirtySet = true; save(); Sync.soon(); }

/* ---------------- 間隔反復 ----------------
   「できた」で 1→2→4→7→15→30→60→120日 と間隔が伸びる。
   「あいまい」は間隔を半分、「できない」は翌日に戻る。7日以上あけても正解した問題を「定着」と数える。 */
const IV = [0, 1, 2, 4, 7, 15, 30, 60, 120];
const MASTER_BOX = 4;
const P = k => S.p[k];
const seenK = k => !!(S.p[k] && S.p[k].s > 0);
const dueK = (k, t = today()) => { const s = S.p[k]; return !!(s && s.s > 0 && s.due && s.due <= t && !s.gone); };
function statusK(k) {
  const s = S.p[k];
  if (!s || !s.s) return 'new';
  if (s.b >= MASTER_BOX) return 'master';
  if (s.l > 0 && s.c / s.s < 0.6) return 'weak';
  return 'learn';
}
function weakScoreK(k) {
  const s = S.p[k]; if (!s || !s.s) return -1;
  return (s.l * 2 + (s.s - s.c)) / (s.s + 1) + (s.b < MASTER_BOX ? 0.5 : 0) + (dueK(k) ? 0.3 : 0);
}
/** g: 'again' | 'hard' | 'good'。初めて答えた問題なら true を返す */
function applyGrade(k, g, extra) {
  const s = S.p[k] || (S.p[k] = { b: 0, due: null, s: 0, c: 0, l: 0 });
  const t = today();
  const wasNew = !s.s;
  s.s++; s.last = Date.now(); s.u = Date.now();
  if (g === 'again') { s.l++; s.b = 1; s.due = addDays(t, 1); }
  else if (g === 'hard') { s.c++; s.b = Math.max(1, s.b); s.due = addDays(t, Math.max(1, Math.round(IV[s.b] / 2))); }
  else { s.c++; s.b = Math.min(IV.length - 1, s.b + 1); s.due = addDays(t, IV[s.b]); }
  if (extra) Object.assign(s, extra);
  S.sync.dirtyP[k] = 1;
  return wasNew;
}

/* ---------------- 出題リストを作る ---------------- */
/** 決まった問題の科目：items と mode から [{key,item}] を作る */
function entriesOf(mod, mode, items) { return items.map(it => ({ key: mod.key(it, mode), item: it })); }

/** 同じ科目のほかの形式（読み⇔書き、英→日⇔日→英など）で、その語を最後に解いた時刻。なければ 0 */
function lastOtherMode(mod, mode, it) {
  const own = mod.key(it, mode);
  let last = 0;
  for (const m of mod.modes || []) {
    const k = mod.key(it, m.id);
    if (k !== own && S.p[k]?.last > last) last = S.p[k].last;
  }
  return last;
}
const dayStartMs = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** 新しい問題の並べ方：ランダムにしてから、ほかの形式でまだ出ていない語を先に（出ていれば古い順） */
function orderFresh(mod, mode, list) {
  return shuffle(list).map(e => ({ e, o: lastOtherMode(mod, mode, e.item) })).sort((a, b) => a.o - b.o).map(x => x.e);
}
/** 今日ほかの形式で解いた語は、復習でも後ろに回す */
function pushBackToday(mod, mode, list) {
  const t0 = dayStartMs();
  const a = [], b = [];
  for (const e of list) (lastOtherMode(mod, mode, e.item) >= t0 ? b : a).push(e);
  return a.concat(b);
}
/** 今日のメニュー用：新しい問題だけ（ランダム）。復習は「復習」タブと3分復習で。
    新しい問題を全部やり終えたら、期限の近い順に出す */
function buildDailySRS(mod, mode, n) {
  const t = today();
  const all = entriesOf(mod, mode, mod.pool(mode, {}));
  const fresh = orderFresh(mod, mode, all.filter(e => !seenK(e.key)));
  let q = fresh.slice(0, n);
  if (q.length < n) {
    const due = pushBackToday(mod, mode, all.filter(e => dueK(e.key, t)).sort((a, b) => P(a.key).due.localeCompare(P(b.key).due)));
    q = q.concat(due.slice(0, n - q.length));
  }
  if (q.length < n) {
    const used = new Set(q.map(e => e.key));
    const rest = all.filter(e => !used.has(e.key)).sort((a, b) => (P(a.key)?.due || '').localeCompare(P(b.key)?.due || ''));
    q = q.concat(rest.slice(0, n - q.length));
  }
  return shuffle(q);
}
function dailyBreakdownSRS(mod, mode, n) {
  const t = today();
  const all = mod.pool(mode, {}).map(it => mod.key(it, mode));
  const due = all.filter(k => dueK(k, t)).length;
  const fresh = all.filter(k => !seenK(k)).length;
  const f = Math.min(fresh, n);
  return { review: n - f, fresh: f, dueTotal: due };
}
/** 自由に学習用：pick = auto | random | weak | new */
function buildCustomSRS(mod, mode, n, pickHow, filt) {
  const all = entriesOf(mod, mode, mod.pool(mode, filt || {}));
  const t = today();
  n = Math.min(n, all.length);
  let q;
  switch (pickHow) {
    case 'random': q = shuffle(all).slice(0, n); break;
    case 'weak': q = shuffle(all).sort((a, b) => weakScoreK(b.key) - weakScoreK(a.key)).slice(0, n); break;
    case 'new': {
      const un = orderFresh(mod, mode, all.filter(e => !seenK(e.key)));
      const rest = all.filter(e => seenK(e.key)).sort((a, b) => P(a.key).b - P(b.key).b);
      q = un.concat(rest).slice(0, n); break;
    }
    default: {
      const due = all.filter(e => dueK(e.key, t)).sort((a, b) => P(a.key).due.localeCompare(P(b.key).due));
      const un = orderFresh(mod, mode, all.filter(e => !seenK(e.key)));
      const rest = all.filter(e => seenK(e.key) && !dueK(e.key, t)).sort((a, b) => (P(a.key).due || '').localeCompare(P(b.key).due || ''));
      q = due.concat(un, rest).slice(0, n);
    }
  }
  return shuffle(q);
}

/* ---------------- 記録の集計 ---------------- */
const taskById = id => S.set.tasks.find(t => t.id === id);
// 読書カードのように、まだ中身が届いていない科目は数えない
const activeTasks = () => S.set.tasks.filter(t => t.on && MD.mod(t.mod) && MD.modeOf(t.mod, t.mode) && (MD.mod(t.mod).kind !== 'srs' || MD.mod(t.mod).items().length));
function sessionsOn(day) { return S.ses.filter(s => s.day === day); }
/** その日にタスクで答えた数（初回の解答のみ） */
function taskDone(task, day = today()) {
  let n = 0;
  for (const s of S.ses) if (s.day === day && s.task === task.id) n += s.n;
  const a = S.active;
  if (a && a.task === task.id && (a.day || day) === day) n += Object.keys(a.first || {}).length;
  return n;
}
function dayStat(day) {
  let n = 0, ok = 0, ms = 0;
  for (const s of S.ses) if (s.day === day) { n += s.n; ok += s.ok; ms += s.ms; }
  const tasks = activeTasks();
  const met = tasks.length > 0 && tasks.every(t => taskDone(t, day) >= t.n);
  const part = n > 0;
  return { n, ok, ms, met, part };
}
/** 1日の目標：今日のメニューを全部終えた日（タスク設定は今のものを使う） */
function goalMetOn(day) {
  if (day === today()) return dayStat(day).met;
  // 過去の日は、その日に「今日のメニューを全部終えた」印で判定
  return S.ses.some(s => s.day === day && s.allDone);
}
/** 3分モードをクリアした日 */
const quickDone = day => S.ses.some(s => s.day === day && s.quick);
/** 連続記録に数える日：メニューを全部終えた日か、3分モードをクリアした日 */
const dayDone = day => goalMetOn(day) || quickDone(day);
/** その日の週（月曜はじまり）の月曜日 */
function weekOf(day) { const w = (parseD(day).getDay() + 6) % 7; return addDays(day, -w); }
/* お守り：7日続けるごとに1個もらえて、最大3個までためられる。
   休んだ日は、続いている途中なら1日につき1個を使って記録を守る（最初から1個持っている） */
const CHARM_MAX = 3, CHARM_EVERY = 7;
function streakInfo() {
  const t = today();
  const todayDone = dayDone(t);
  const days = [...new Set(S.ses.filter(s => s.allDone || s.quick).map(s => s.day))].sort();
  let charms = 1, run = 0, best = 0, earned = 0;
  const frozen = [];
  {
    for (let d = days[0] && days[0] < t ? days[0] : t, guard = 0; d <= t && guard < 4000; d = addDays(d, 1), guard++) {
      if (dayDone(d)) {
        run++; earned++; best = Math.max(best, run);
        if (earned % CHARM_EVERY === 0 && charms < CHARM_MAX) charms++;
      } else if (d === t) {
        // 今日はまだ途中なので、休み扱いにしない
      } else if (run > 0 && charms > 0) {
        charms--; frozen.push(d);
      } else { run = 0; earned = 0; }
    }
  }
  const nextIn = charms >= CHARM_MAX ? 0 : CHARM_EVERY - (earned % CHARM_EVERY);
  return { cur: run, best, todayDone, frozen, charms, charmMax: CHARM_MAX, nextIn, charmLeft: charms > 0 };
}
function totals() {
  let n = 0, ok = 0, ms = 0;
  for (const s of S.ses) { n += s.n; ok += s.ok; ms += s.ms; }
  const days = new Set(S.ses.map(s => s.day)).size;
  return { n, ok, ms, days };
}
function fmtTime(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return { v: m, u: '分' };
  return { v: Math.floor(m / 60) + '.' + Math.floor((m % 60) / 6), u: '時間' };
}

/* =========================================================
   同期（Supabase）
   - 端末内の記録が正。ログイン中は変わった分だけ送り、全体を取り込んで新しい方を残す
   ========================================================= */
const Sync = {
  client: null, user: null, busy: false, timer: null, status: 'off', err: '',
  listeners: [],
  on(fn) { this.listeners.push(fn); },
  emit() { this.listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); },
  setStatus(s, err = '') { this.status = s; this.err = err; this.emit(); },

  async lib() {
    if (window.supabase?.createClient) return window.supabase;
    await new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
      sc.onload = res; sc.onerror = () => rej(new Error('通信できません'));
      document.head.appendChild(sc);
    });
    return window.supabase;
  },
  async init() {
    const cfg = window.MD_CONFIG;
    if (!cfg?.supabaseUrl) return;
    try {
      const lib = await this.lib();
      this.client = lib.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'mainichi-drill-auth' } });
      const { data } = await this.client.auth.getSession();
      this.user = data.session?.user || null;
      this.client.auth.onAuthStateChange((ev, session) => {
        // 再設定メールのリンクから戻ってきたとき
        if (ev === 'PASSWORD_RECOVERY') setTimeout(() => document.dispatchEvent(new CustomEvent('md:recovery')), 300);
        const was = this.user?.id;
        this.user = session?.user || null;
        if (this.user && this.user.id !== was) { S.sync.email = this.user.email; save(); this.run(true); }
        if (!this.user) this.setStatus('off');
      });
      if (this.user) { S.sync.email = this.user.email; this.run(true); }
      else this.setStatus('off');
    } catch (e) {
      this.setStatus('offline', e.message);
    }
  },
  async signIn(email, password) {
    if (!this.client) await this.init();
    if (!this.client) throw new Error('接続先が設定されていません');
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    this.user = data.user; S.sync.email = email; save();
    await this.run(true);
  },
  async signUp(email, password) {
    if (!this.client) await this.init();
    const { data, error } = await this.client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error;
    if (data.session) { this.user = data.user; S.sync.email = email; save(); await this.run(true); return 'in'; }
    // 登録済みのアドレスだと、メールは送られず identities が空で返ってくる
    if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) return 'exists';
    return 'confirm';
  },
  // Googleでログイン：Googleの画面へ移動し、終わるとこのアプリに戻ってくる
  async signInGoogle() {
    if (!this.client) await this.init();
    if (!this.client) throw new Error('接続先が設定されていません');
    const { error } = await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    if (error) throw error;
  },
  // パスワードを忘れたとき：再設定のメールを送る
  async resetPassword(email) {
    if (!this.client) await this.init();
    const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
  },
  async updatePassword(password) {
    const { error } = await this.client.auth.updateUser({ password });
    if (error) throw error;
  },
  async signOut() {
    if (this.client) await this.client.auth.signOut();
    this.user = null; this.setStatus('off');
    window.mdBooksClear?.();
  },
  soon(ms = 2500) {
    if (!this.user) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(false), ms);
  },
  async run(full) {
    if (!this.client || !this.user || this.busy) return;
    if (!navigator.onLine) { this.setStatus('offline'); return; }
    this.busy = true; this.setStatus('syncing');
    try {
      await this.push();
      if (full || Date.now() - (S.sync.last || 0) > 5 * 60000) await this.pull();
      S.sync.last = Date.now(); save();
      this.setStatus('ok');
    } catch (e) {
      console.error(e);
      this.setStatus('error', e.message || String(e));
    } finally { this.busy = false; }
  },
  async push() {
    const c = this.client, uidv = this.user.id;
    // 問題ごとの記録
    const keys = Object.keys(S.sync.dirtyP);
    for (let i = 0; i < keys.length; i += 400) {
      const chunk = keys.slice(i, i + 400).filter(k => S.p[k]);
      if (!chunk.length) continue;
      const rows = chunk.map(k => ({ user_id: uidv, item_key: k, data: S.p[k], updated_at: new Date(S.p[k].u || Date.now()).toISOString() }));
      const { error } = await c.from('md_progress').upsert(rows, { onConflict: 'user_id,item_key' });
      if (error) throw error;
      chunk.forEach(k => delete S.sync.dirtyP[k]);
    }
    // セッション
    const sids = Object.keys(S.sync.dirtyS);
    if (sids.length) {
      const map = new Map(S.ses.map(s => [s.id, s]));
      const rows = sids.filter(id => map.has(id)).map(id => ({ user_id: uidv, id, day: map.get(id).day, data: map.get(id) }));
      for (let i = 0; i < rows.length; i += 400) {
        const { error } = await c.from('md_sessions').upsert(rows.slice(i, i + 400), { onConflict: 'user_id,id' });
        if (error) throw error;
      }
      sids.forEach(id => delete S.sync.dirtyS[id]);
    }
    // 設定
    if (S.sync.dirtySet) {
      const { error } = await c.from('md_settings').upsert({ user_id: uidv, data: S.set, updated_at: new Date(S.set.u || Date.now()).toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
      S.sync.dirtySet = false;
    }
    save();
  },
  async pull() {
    const c = this.client;
    let changed = false;
    // 問題ごとの記録：新しい方を残す
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c.from('md_progress').select('item_key,data').range(from, from + 999);
      if (error) throw error;
      for (const r of data) {
        const loc = S.p[r.item_key];
        if (!loc || (r.data.u || 0) > (loc.u || 0)) { S.p[r.item_key] = r.data; changed = true; delete S.sync.dirtyP[r.item_key]; }
        else if ((loc.u || 0) > (r.data.u || 0)) S.sync.dirtyP[r.item_key] = 1;
      }
      if (data.length < 1000) break;
    }
    // セッション：足りないものを足す
    const have = new Set(S.ses.map(s => s.id));
    const since = addDays(today(), -400);
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c.from('md_sessions').select('id,data').gte('day', since).range(from, from + 999);
      if (error) throw error;
      for (const r of data) if (!have.has(r.id)) { S.ses.push(r.data); have.add(r.id); changed = true; }
      if (data.length < 1000) break;
    }
    // 端末にしかないセッションは送る
    // （初回ログイン時：ログイン前に記録した分も同期する）
    const { data: srv, error: e2 } = await c.from('md_sessions').select('id').gte('day', since);
    if (e2) throw e2;
    const onSrv = new Set(srv.map(r => r.id));
    for (const s of S.ses) if (!onSrv.has(s.id) && s.day >= since) S.sync.dirtyS[s.id] = 1;
    S.ses.sort((a, b) => b.at - a.at);
    // 設定
    const { data: st, error: e3 } = await c.from('md_settings').select('data').maybeSingle();
    if (e3) throw e3;
    if (st?.data && (st.data.u || 0) > (S.set.u || 0)) { S.set = merge(structuredClone(DEFAULT.set), st.data); changed = true; }
    else if (!st || (S.set.u || 0) > (st.data?.u || 0)) S.sync.dirtySet = true;
    // 読書カード（本人しか読めない表）。表がなくても同期は止めない
    try {
      const { data: bk, error: e4 } = await c.from('md_books').select('data').range(0, 1999);
      if (!e4 && bk) {
        const list = bk.map(r => r.data).sort((a, b) => a.id < b.id ? -1 : 1);
        if (JSON.stringify(list) !== (localStorage.getItem('mainichi-drill-books') || '[]')) { window.mdBooksSave?.(list); changed = true; }
      }
    } catch (e) { console.warn(e); }
    save();
    if (Object.keys(S.sync.dirtyP).length || Object.keys(S.sync.dirtyS).length || S.sync.dirtySet) await this.push();
    if (changed) document.dispatchEvent(new CustomEvent('md:synced'));
  },
};
addEventListener('online', () => Sync.run(false));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.run(false); });

/* ---------------- 大きな数（万・億）と、フェルミ推定の計算 ---------------- */
function fmtBig(v) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v), r = x => +x.toPrecision(3);
  if (a >= 1e8) return r(v / 1e8).toLocaleString('ja-JP') + '億';
  if (a >= 1e4) return r(v / 1e4).toLocaleString('ja-JP') + '万';
  return r(v).toLocaleString('ja-JP');
}
// 「1.2億」「3万」「1,000」「0.6」「60%」を数にする
function parseJa(s) {
  s = String(s || '').replace(/[,，\s]/g, '').replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  if (!s) return NaN;
  let m = 1;
  if (/%$/.test(s)) { m = 0.01; s = s.slice(0, -1); }
  let v = 0, rest = s;
  const oku = rest.match(/^([\d.]+)億(.*)$/); if (oku) { v += parseFloat(oku[1]) * 1e8; rest = oku[2]; }
  const man = rest.match(/^([\d.]+)万(.*)$/); if (man) { v += parseFloat(man[1]) * 1e4; rest = man[2]; }
  if (rest) { if (!/^[\d.]+$/.test(rest)) return NaN; v += parseFloat(rest); }
  return v * m;
}
function fermiCalc(vals, f) {
  let v = 1;
  for (let i = 0; i < f.length; i++) { const x = vals[i]; if (!isFinite(x)) return NaN; v = f[i][3] ? v / x : v * x; }
  return v;
}
