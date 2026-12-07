/* 暗算：問題はその場で自動で作る。間違えた問題だけを記録して、翌日以降に出し直す */
(() => {
  const hash = s => { let h = 5381; for (const ch of s) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
  const C = n => fmtN(n);
  const TYPES = {
    add: '足し算', sub: '引き算', mul: '掛け算', div: '割り算',
    pct: 'パーセント', chg: '増減率', disc: '割引・割増', tax: '税込・税抜', share: '構成比',
    margin: '利益率', bep: '損益分岐点', unit: '単位変換', est: '概算', per: '1人あたり',
  };
  const GROUP = {
    calc: ['add', 'sub', 'mul', 'div'],
    pct: ['pct', 'chg', 'disc', 'tax', 'share'],
    biz: ['margin', 'bep', 'unit', 'est', 'per'],
  };
  GROUP.mix = [...GROUP.calc, ...GROUP.pct, ...GROUP.biz];

  const digits = d => rnd(10 ** (d - 1), 10 ** d - 1);
  const GEN = {
    add(L) {
      const [a, b] = L === 1 ? [digits(2), digits(2)] : L === 2 ? [digits(3), rnd(20, 999)] : [digits(4), digits(3)];
      return { q: `${C(a)} ＋ ${C(b)}`, a: a + b, ex: `${C(a)} ＋ ${C(b)} ＝ ${C(a + b)}` };
    },
    sub(L) {
      let [a, b] = L === 1 ? [digits(2), digits(2)] : L === 2 ? [digits(3), rnd(20, 999)] : [digits(4), digits(3)];
      if (b > a) [a, b] = [b, a];
      return { q: `${C(a)} − ${C(b)}`, a: a - b, ex: `${C(a)} − ${C(b)} ＝ ${C(a - b)}` };
    },
    mul(L) {
      const [a, b] = L === 1 ? [rnd(12, 99), rnd(2, 9)] : L === 2 ? [rnd(11, 39), rnd(11, 19)] : pick([[rnd(21, 99), rnd(21, 99)], [rnd(101, 999), rnd(3, 9)]]);
      const hint = b >= 10 && b < 20 ? `（${C(a)}×10＋${C(a)}×${b - 10}）` : '';
      return { q: `${C(a)} × ${C(b)}`, a: a * b, ex: `${C(a)} × ${C(b)} ＝ ${C(a * b)}${hint}` };
    },
    div(L) {
      const [b, c] = L === 1 ? [rnd(2, 9), rnd(2, 19)] : L === 2 ? [rnd(3, 9), rnd(12, 99)] : [rnd(11, 29), rnd(12, 99)];
      const a = b * c;
      return { q: `${C(a)} ÷ ${C(b)}`, a: c, ex: `${C(a)} ÷ ${C(b)} ＝ ${C(c)}（${C(b)}×${C(c)}＝${C(a)}）` };
    },
    pct(L) {
      const p = pick(L === 1 ? [10, 20, 25, 50, 5] : L === 2 ? [5, 15, 20, 25, 30, 40, 12, 8] : [3, 7, 12, 15, 18, 35, 45, 6]);
      const base = rnd(2, L === 3 ? 99 : 40) * (L === 1 ? 100 : 100);
      const ans = base * p / 100;
      return { q: `${C(base)} の ${p}％ は？`, a: ans, ex: `${C(base)} × ${p / 100} ＝ ${C(ans)}（1％＝${C(base / 100)}）` };
    },
    chg(L) {
      const r = pick(L === 1 ? [10, 20, -10, 50, 5] : [5, 15, 25, -5, -15, -20, 12, 8, 30]);
      const base = rnd(4, L === 3 ? 99 : 40) * 100;
      const now = base * (100 + r) / 100;
      return { q: `前年 ${C(base)}万円 → 今年 ${C(now)}万円。前年比の増減率は？`, a: r, unit: '％', ex: `(${C(now)} − ${C(base)}) ÷ ${C(base)} ＝ ${r}％（${r >= 0 ? '増加' : '減少'}）`, neg: true };
    },
    disc(L) {
      const price = rnd(10, L === 1 ? 50 : 98) * 100;
      const k = rnd(1, 4); const up = L >= 2 && Math.random() < .35;
      const ans = up ? price * (10 + k) / 10 : price * (10 - k) / 10;
      return { q: `${C(price)}円 の ${k}割${up ? '増し' : '引き'} は？`, a: ans, unit: '円', ex: `${C(price)} × ${up ? (10 + k) / 10 : (10 - k) / 10} ＝ ${C(ans)}円` };
    },
    tax(L) {
      const base = rnd(10, L === 1 ? 100 : 980) * 10;
      const inc = Math.round(base * 1.1);
      if (Math.random() < .5) return { q: `税抜 ${C(base)}円。税込（10％）は？`, a: inc, unit: '円', ex: `${C(base)} × 1.1 ＝ ${C(inc)}円` };
      return { q: `税込 ${C(inc)}円（10％）。税抜は？`, a: base, unit: '円', ex: `${C(inc)} ÷ 1.1 ＝ ${C(base)}円` };
    },
    share(L) {
      const p = pick(L === 1 ? [10, 20, 25, 50, 75] : [5, 15, 35, 40, 45, 60, 12, 8, 24]);
      const total = rnd(2, 30) * (L === 1 ? 100 : 500);
      const part = total * p / 100;
      return { q: `全体 ${C(total)} のうち ${C(part)} は何％？`, a: p, unit: '％', ex: `${C(part)} ÷ ${C(total)} ＝ ${p}％` };
    },
    margin(L) {
      if (Math.random() < .5) {
        const r = rnd(2, L === 1 ? 10 : 20); const sales = rnd(5, 99) * 100; const prof = sales * r / 100;
        return { q: `売上高 ${C(sales)}万円、営業利益 ${C(prof)}万円。営業利益率は？`, a: r, unit: '％', ex: `${C(prof)} ÷ ${C(sales)} ＝ ${r}％` };
      }
      const r = pick([20, 25, 30, 35, 40, 45, 50, 60]); const price = rnd(4, 60) * 100; const cost = price * (100 - r) / 100;
      return { q: `売価 ${C(price)}円、原価 ${C(cost)}円。粗利率は？`, a: r, unit: '％', ex: `(${C(price)} − ${C(cost)}) ÷ ${C(price)} ＝ ${r}％` };
    },
    bep(L) {
      const v = pick([20, 30, 40, 50, 60, 70, 75, 80]); const bep = rnd(2, L === 1 ? 20 : 60) * 100; const fixed = bep * (100 - v) / 100;
      if (L >= 2 && Math.random() < .4) {
        const sales = bep + rnd(1, 10) * 100;
        const mp = sales * (100 - v) / 100;
        return { q: `売上高 ${C(sales)}万円、変動費率 ${v}％。限界利益は？`, a: mp, unit: '万円', ex: `${C(sales)} × (1 − ${v / 100}) ＝ ${C(mp)}万円` };
      }
      return { q: `固定費 ${C(fixed)}万円、変動費率 ${v}％。損益分岐点売上高は？`, a: bep, unit: '万円', ex: `固定費 ÷ 限界利益率 ＝ ${C(fixed)} ÷ ${(100 - v) / 100} ＝ ${C(bep)}万円` };
    },
    unit(L) {
      const t = rnd(0, 2);
      if (t === 0) { const x = rnd(5, 99) / 10; const a = Math.round(x * 10000); return { q: `${x}億円 は何万円？`, a, unit: '万円', ex: `1億円 ＝ 1万万円 → ${x} × 10,000 ＝ ${C(a)}万円` }; }
      if (t === 1) { const y = rnd(2, 180) * 500; const a = y / 10000; return { q: `${C(y)}万円 は何億円？`, a, unit: '億円', ex: `${C(y)} ÷ 10,000 ＝ ${a}億円` }; }
      const z = rnd(5, 999); const a = z / 100;
      return { q: `${C(z)}百万円 は何億円？`, a, unit: '億円', ex: `100百万円 ＝ 1億円 → ${C(z)} ÷ 100 ＝ ${a}億円` };
    },
    est(L) {
      const a = rnd(L === 1 ? 21 : 101, L === 1 ? 99 : 999), b = rnd(L === 3 ? 101 : 11, L === 3 ? 999 : 99);
      const op = Math.random() < .7 ? '×' : '÷';
      if (op === '×') { const v = a * b; return { q: `${C(a)} × ${C(b)} は だいたい？（誤差5％までOK）`, a: v, tol: v * .05, ex: `正確には ${C(v)}。${C(Math.round(a / 10) * 10)} × ${C(b)} のように切りのいい数で考える` }; }
      const n = a * b + rnd(0, b - 1); const v = n / b;
      return { q: `${C(n)} ÷ ${C(b)} は だいたい？（誤差5％までOK）`, a: Math.round(v * 10) / 10, tol: v * .05, ex: `正確には 約${C(Math.round(v * 10) / 10)}` };
    },
    per(L) {
      const people = pick([4, 5, 8, 12, 15, 20, 25, 40]); const each = rnd(3, L === 1 ? 30 : 120) * (L === 1 ? 10 : 5);
      const total = people * each;
      return { q: `売上 ${C(total)}万円 を ${people}人 で上げた。1人あたりは？`, a: each, unit: '万円', ex: `${C(total)} ÷ ${people} ＝ ${C(each)}万円` };
    },
  };

  function make(type, L) {
    const p = GEN[type](L);
    p.t = type; p.L = L;
    p.key = 'anzan:' + hash(type + '|' + p.q);
    return p;
  }

  MD.register({
    id: 'anzan', name: '暗算', short: '暗算', icon: 'calculate', tone: 'az',
    desc: '四則計算・パーセント・ビジネス数字（自動で出題）',
    kind: 'gen',
    unit: '問',
    modes: [
      { id: 'mix', name: '全部ランダム', icon: 'shuffle', type: 'number' },
      { id: 'calc', name: '四則計算', icon: 'calculate', type: 'number' },
      { id: 'pct', name: 'パーセント', icon: 'percent', type: 'number' },
      { id: 'biz', name: 'ビジネス数字', icon: 'monitoring', type: 'number' },
    ],
    filters: [
      { id: 'lv', label: 'むずかしさ', type: 'seg', opts: [{ v: 1, l: 'かんたん' }, { v: 2, l: 'ふつう' }, { v: 3, l: 'むずかしい' }], def: 2 },
    ],
    types: TYPES,
    /** 復習（間違えた問題）を先に、残りを新しく作る */
    generate(mode, n, f = {}, opt = {}) {
      const L = f.lv || 2;
      const types = GROUP[mode] || GROUP.mix;
      const t = today();
      let review = [];
      if (opt.review !== false) {
        review = Object.entries(S.p)
          .filter(([k, v]) => k.startsWith('anzan:') && v.q && !v.gone && v.due && v.due <= t && types.includes(v.q.t))
          .sort((a, b) => a[1].due.localeCompare(b[1].due))
          .slice(0, opt.reviewOnly ? n : Math.ceil(n / 2))
          .map(([k, v]) => ({ key: k, item: v.q, review: true }));
      }
      const out = review.slice();
      const seen = new Set(out.map(e => e.key));
      let guard = 0;
      while (out.length < n && guard++ < n * 20 && !opt.reviewOnly) {
        const p = make(pick(types), L);
        if (seen.has(p.key)) continue;
        seen.add(p.key); out.push({ key: p.key, item: p });
      }
      return shuffle(out);
    },
    reviewCount(mode) {
      const types = GROUP[mode] || GROUP.mix; const t = today();
      return Object.entries(S.p).filter(([k, v]) => k.startsWith('anzan:') && v.q && !v.gone && v.due && v.due <= t && types.includes(v.q.t)).length;
    },
    /** 記録：間違えたら保存、復習問題に3回続けて正解したら卒業 */
    record(e, ok) {
      if (!ok) { applyGrade(e.key, 'again', { q: e.item, gone: false }); return; }
      if (S.p[e.key]) { applyGrade(e.key, 'good'); if (S.p[e.key].b >= 3) S.p[e.key].gone = true; }
    },
    question(p) {
      return {
        type: 'number', badges: `<span class="badge az"><span class="ms">calculate</span>暗算・${TYPES[p.t]}</span>`,
        prompt: `<p class="az-q">${esc(p.q)}</p>`,
        answer: p.a, tol: p.tol || 0, unit: p.unit || '', neg: !!p.neg,
        explain: `<div class="sec desc"><h4><span class="ms">lightbulb</span>考え方</h4><p>${esc(p.ex)}</p></div>`,
      };
    },
    label: p => p.q,
    sub: p => `答え ${fmtN(p.a)}${p.unit || ''}`,
  });
})();
