/* 財務諸表：架空の会社の損益計算書（P/L）と貸借対照表（B/S）を毎回作り、
   ・指標を計算する問題（電卓なしで、だいたい合えば正解）
   ・前期と当期を比べて「ここから何が見えるか」を選ぶ問題
   を出す。間違えた問題は保存して、翌日以降に出し直す */
(() => {
  const hash = s => { let h = 5381; for (const ch of s) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
  const rf = (lo, hi) => lo + Math.random() * (hi - lo);
  const R = Math.round;
  const C = n => fmtN(n);

  /** 会社の数字を作る（単位：百万円） */
  function build(p) {
    const S = R(p.S), COGS = R(S * p.cr), GP = S - COGS, SGA = R(S * p.sr), OP = GP - SGA;
    const cash = R(S * p.cm / 12), recv = R(S * p.rd / 365), inv = R(COGS * p.id / 365);
    const CA = cash + recv + inv, FA = R(S * p.fa), TA = CA + FA;
    const pay = R(COGS * p.pd / 365), oth = R(S * .03), debtS = R(TA * p.ds), CL = pay + debtS + oth, debtL = R(TA * p.dl);
    const E = TA - CL - debtL;
    const INT = R((debtS + debtL) * .02), ORD = OP - INT, NI = ORD > 0 ? R(ORD * .7) : ORD;
    return { S, COGS, GP, SGA, OP, INT, ORD, NI, cash, recv, inv, CA, FA, TA, pay, debtS, oth, CL, debtL, E };
  }
  function baseParams() {
    return {
      S: rnd(30, 300) * 10, cr: rf(.55, .78), sr: rf(.12, .3), cm: rf(1, 3), rd: rf(35, 75), id: rf(20, 60),
      fa: rf(.3, .9), pd: rf(30, 60), ds: rf(.05, .18), dl: rf(.1, .3),
    };
  }
  function company() {
    for (let i = 0; i < 50; i++) {
      const p = baseParams(); const f = build(p);
      if (f.OP > 0 && f.E / f.TA > .15 && f.E / f.TA < .75) return { p, f };
    }
    const p = { S: 1000, cr: .65, sr: .25, cm: 2, rd: 60, id: 40, fa: .6, pd: 45, ds: .1, dl: .2 }; return { p, f: build(p) };
  }

  /* 指標 */
  const M = {
    gpm: { n: '売上総利益率', u: '％', calc: f => f.GP / f.S * 100, tol: .6, d: 1, f: '売上総利益 ÷ 売上高', sheet: 'pl', what: '商品やサービスそのものの「もうけの厚さ」' },
    opm: { n: '営業利益率', u: '％', calc: f => f.OP / f.S * 100, tol: .6, d: 1, f: '営業利益 ÷ 売上高', sheet: 'pl', what: '本業でどれだけ効率よく稼げているか' },
    sgr: { n: '売上高販管費率', u: '％', calc: f => f.SGA / f.S * 100, tol: .6, d: 1, f: '販管費 ÷ 売上高', sheet: 'pl', what: '人件費・広告費などの負担の重さ' },
    eqr: { n: '自己資本比率', u: '％', calc: f => f.E / f.TA * 100, tol: .6, d: 1, f: '純資産 ÷ 総資産', sheet: 'bs', what: '返さなくてよいお金の割合＝長い目で見た安全性' },
    cur: { n: '流動比率', u: '％', calc: f => f.CA / f.CL * 100, tol: 1.5, d: 0, f: '流動資産 ÷ 流動負債', sheet: 'bs', what: '1年以内の支払いに対する余裕（短期の安全性）' },
    qck: { n: '当座比率', u: '％', calc: f => (f.cash + f.recv) / f.CL * 100, tol: 1.5, d: 0, f: '(現金預金＋売上債権) ÷ 流動負債', sheet: 'bs', what: '在庫を除いた、すぐ払えるお金での支払余力' },
    fxr: { n: '固定比率', u: '％', calc: f => f.FA / f.E * 100, tol: 1.5, d: 0, f: '固定資産 ÷ 純資産', sheet: 'bs', what: '設備などの長く使う資産を自己資本でまかなえているか（低いほど安全）' },
    roa: { n: 'ROA（総資産利益率）', u: '％', calc: f => f.NI / f.TA * 100, tol: .4, d: 1, f: '当期純利益 ÷ 総資産', sheet: 'both', what: '会社の資産全体を使ってどれだけ利益を出したか' },
    roe: { n: 'ROE（自己資本利益率）', u: '％', calc: f => f.NI / f.E * 100, tol: .6, d: 1, f: '当期純利益 ÷ 純資産', sheet: 'both', what: '株主のお金でどれだけ利益を出したか' },
    tat: { n: '総資産回転率', u: '回', calc: f => f.S / f.TA, tol: .06, d: 2, f: '売上高 ÷ 総資産', sheet: 'both', what: '資産を売上にどれだけ効率よく変えているか' },
    rcd: { n: '売上債権回転日数', u: '日', calc: f => f.recv / f.S * 365, tol: 2.5, d: 0, f: '売上債権 ÷ 売上高 × 365', sheet: 'both', what: '売ってから代金を回収するまでの日数' },
    ivd: { n: '棚卸資産回転日数', u: '日', calc: f => f.inv / f.COGS * 365, tol: 2.5, d: 0, f: '棚卸資産 ÷ 売上原価 × 365', sheet: 'both', what: '在庫が売れるまでのおおよその日数' },
  };
  const LV_SET = { 1: ['gpm', 'opm', 'eqr', 'cur', 'sgr'], 2: ['gpm', 'opm', 'eqr', 'cur', 'qck', 'roa', 'roe', 'sgr', 'fxr'], 3: Object.keys(M) };

  /* 表 */
  const PL_ROWS = [['売上高', 'S'], ['売上原価', 'COGS'], ['売上総利益', 'GP', 'sum'], ['販売費及び一般管理費', 'SGA'], ['営業利益', 'OP', 'sum'], ['支払利息など', 'INT'], ['経常利益', 'ORD', 'sum'], ['当期純利益', 'NI', 'sum']];
  const BSA = [['現金預金', 'cash'], ['売上債権', 'recv'], ['棚卸資産', 'inv'], ['流動資産 計', 'CA', 'sum'], ['固定資産', 'FA'], ['資産 合計', 'TA', 'sum']];
  const BSL = [['買入債務', 'pay'], ['短期借入金', 'debtS'], ['その他流動負債', 'oth'], ['流動負債 計', 'CL', 'sum'], ['長期借入金', 'debtL'], ['純資産', 'E', 'sum']];
  function table(title, rows, cols) {
    const two = cols.length > 1;
    return `<div class="fs-box"><h5>${title}</h5><table>${two ? `<tr><th></th><th>前期</th><th>当期</th></tr>` : ''}${rows.map(([l, k, cls]) =>
      `<tr class="${cls || ''}"><td>${l}</td>${cols.map(f => `<td>${C(f[k])}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }
  function sheets(which, cols) {
    const pl = table('損益計算書（P/L）', PL_ROWS, cols);
    const bs = table('貸借対照表（B/S）資産', BSA, cols) + table('負債・純資産', BSL, cols);
    const inner = which === 'pl' ? `<div class="fs one">${pl}</div>` : which === 'bs' ? `<div class="fs">${bs}</div>` : `<div class="fs one">${pl}</div><div class="fs">${bs}</div>`;
    return inner + '<p class="fs-note">単位：百万円</p>';
  }
  const fmtV = (v, d) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });

  /* 前期・当期の比較で読み取る */
  const CHG = [
    { k: 'sales', get: f => f.S, rel: true, th: .06, up: '売上高が前期より増えている（増収）', dn: '売上高が前期より減っている（減収）' },
    { k: 'gpm', get: f => f.GP / f.S * 100, th: 1.5, up: '売上総利益率が上がった（値上げや原価の低減が考えられる）', dn: '売上総利益率が下がった（値下げや仕入・原材料の値上がりが考えられる）' },
    { k: 'sgr', get: f => f.SGA / f.S * 100, th: 1.5, up: '売上に対する販管費の割合が増えた（人件費・広告費などがかさんでいる）', dn: '売上に対する販管費の割合が減った（経費の効率が良くなった）' },
    { k: 'opm', get: f => f.OP / f.S * 100, th: 1.2, up: '営業利益率が改善し、本業の稼ぐ力が上がった', dn: '営業利益率が悪化し、本業の稼ぐ力が落ちた' },
    { k: 'eqr', get: f => f.E / f.TA * 100, th: 2.5, up: '自己資本比率が上がり、長期の安全性が高まった', dn: '自己資本比率が下がり、借入などへの依存が高まった' },
    { k: 'cur', get: f => f.CA / f.CL * 100, th: 10, up: '流動比率が上がり、短期の支払余力が増えた', dn: '流動比率が下がり、短期の支払余力が弱まった' },
    { k: 'rcd', get: f => f.recv / f.S * 365, th: 7, up: '売上債権回転日数が延び、代金の回収が遅くなっている', dn: '売上債権回転日数が縮み、代金の回収が早くなっている' },
    { k: 'ivd', get: f => f.inv / f.COGS * 365, th: 7, up: '棚卸資産回転日数が延び、在庫がだぶつき気味になっている', dn: '棚卸資産回転日数が縮み、在庫が早く売れている' },
    { k: 'debt', get: f => f.debtS + f.debtL, rel: true, th: .12, up: '借入金（有利子負債）が増えている', dn: '借入金（有利子負債）が減っている' },
  ];
  function compare() {
    for (let t = 0; t < 80; t++) {
      const a = company();
      const p2 = { ...a.p };
      const levers = shuffle(['S', 'cr', 'sr', 'rd', 'id', 'debt', 'cm']).slice(0, rnd(3, 4));
      for (const l of levers) {
        const s = Math.random() < .5 ? -1 : 1;
        if (l === 'S') p2.S = a.p.S * (1 + s * rf(.1, .25));
        if (l === 'cr') p2.cr = a.p.cr + s * rf(.04, .07);
        if (l === 'sr') p2.sr = Math.max(.08, a.p.sr + s * rf(.03, .05));
        if (l === 'rd') p2.rd = Math.max(15, a.p.rd + s * rf(15, 30));
        if (l === 'id') p2.id = Math.max(10, a.p.id + s * rf(15, 30));
        if (l === 'debt') { p2.ds = a.p.ds * (1 + s * rf(.4, .7)); p2.dl = a.p.dl * (1 + s * rf(.4, .7)); }
        if (l === 'cm') p2.cm = Math.max(.5, a.p.cm + s * rf(1, 1.5));
      }
      const f1 = a.f, f2 = build(p2);
      if (f2.E / f2.TA < .08) continue;
      const sig = [], quiet = [];
      for (const c of CHG) {
        const v1 = c.get(f1), v2 = c.get(f2);
        const d = c.rel ? (v2 - v1) / Math.abs(v1) : v2 - v1;
        if (Math.abs(d) >= c.th) sig.push({ c, dir: d > 0 ? 'up' : 'dn', v1, v2 });
        else if (Math.abs(d) < c.th / 3) quiet.push({ c, v1, v2 });
      }
      if (sig.length >= 3) return { f1, f2, sig, quiet };
    }
    return null;
  }
  function makeRead() {
    const x = compare(); if (!x) return null;
    const right = pick(x.sig);
    const wrong = shuffle(x.sig.filter(s => s !== right)).map(s => s.c[s.dir === 'up' ? 'dn' : 'up']);
    // 変化がほとんどない指標について「大きく変わった」と言う選択肢も誤り
    for (const q of shuffle(x.quiet)) wrong.push(q.c[Math.random() < .5 ? 'up' : 'dn']);
    const opts = [right.c[right.dir], ...wrong.slice(0, 3)];
    const rows = CHG.map(c => {
      const v1 = c.get(x.f1), v2 = c.get(x.f2);
      const unit = c.k === 'sales' || c.k === 'debt' ? '' : c.k === 'rcd' || c.k === 'ivd' ? '日' : '％';
      const lbl = { sales: '売上高', gpm: '売上総利益率', sgr: '販管費率', opm: '営業利益率', eqr: '自己資本比率', cur: '流動比率', rcd: '売上債権回転日数', ivd: '棚卸資産回転日数', debt: '借入金' }[c.k];
      return `<tr class="${x.sig.some(s => s.c === c) ? 'hl' : ''}"><td>${lbl}</td><td>${fmtV(v1, unit === '％' ? 1 : 0)}${unit}</td><td>${fmtV(v2, unit === '％' ? 1 : 0)}${unit}</td></tr>`;
    }).join('');
    return {
      t: 'read', f1: x.f1, f2: x.f2, opts, ok: 0,
      q: '前期と比べて、この会社について正しく読み取れることは？',
      ex: `<div class="fs-box"><h5>主な指標の変化（色つき＝大きく変わったもの）</h5><table><tr><th></th><th>前期</th><th>当期</th></tr>${rows}</table></div>`,
    };
  }
  function makeRatio(L) {
    const k = pick(LV_SET[L] || LV_SET[2]); const m = M[k];
    const { f } = company();
    const v = m.calc(f);
    return { t: k, f, a: Math.round(v * 10 ** m.d) / 10 ** m.d, tol: m.tol, unit: m.u, q: `${m.n} は？${m.d ? `（${m.d === 2 ? '小数第2位' : '小数第1位'}まで・だいたい合えば正解）` : '（だいたい合えば正解）'}` };
  }
  function make(mode, L) {
    const kind = mode === 'mix' ? (Math.random() < .5 ? 'ratio' : 'read') : mode;
    const p = kind === 'read' ? (makeRead() || makeRatio(L)) : makeRatio(L);
    p.key = 'zaimu:' + hash(p.t + '|' + JSON.stringify(p.f || p.f2));
    return p;
  }

  const TYPES = Object.fromEntries(Object.entries(M).map(([k, m]) => [k, m.n]));
  TYPES.read = '読み解き';

  MD.register({
    id: 'zaimu', name: '財務諸表', short: '財務', icon: 'account_balance', tone: 'zm',
    desc: 'P/LとB/Sから指標を計算し、前期との比較で会社の状態を読み解く（毎回ちがう会社が出ます）',
    kind: 'gen',
    unit: '問',
    modes: [
      { id: 'mix', name: 'ミックス', icon: 'shuffle', type: 'number' },
      { id: 'ratio', name: '指標を計算', icon: 'percent', type: 'number' },
      { id: 'read', name: '読み解き', icon: 'query_stats', type: 'choice' },
    ],
    filters: [
      { id: 'lv', label: 'むずかしさ（計算する指標の種類）', type: 'seg', opts: [{ v: 1, l: '基本' }, { v: 2, l: 'ふつう' }, { v: 3, l: '全部' }], def: 2 },
    ],
    types: TYPES,
    generate(mode, n, f = {}, opt = {}) {
      const L = f.lv || 2, t = today();
      const okType = v => mode === 'mix' || (mode === 'read' ? v.q.t === 'read' : v.q.t !== 'read');
      let review = [];
      if (opt.review !== false) {
        review = Object.entries(S.p)
          .filter(([k, v]) => k.startsWith('zaimu:') && v.q && !v.gone && v.due && v.due <= t && okType(v))
          .sort((a, b) => a[1].due.localeCompare(b[1].due))
          .slice(0, opt.reviewOnly ? n : Math.ceil(n / 2))
          .map(([k, v]) => ({ key: k, item: v.q, review: true }));
      }
      const out = review.slice();
      while (out.length < n && !opt.reviewOnly) { const p = make(mode, L); out.push({ key: p.key, item: p }); }
      return shuffle(out);
    },
    reviewCount(mode) {
      const t = today();
      return Object.entries(S.p).filter(([k, v]) => k.startsWith('zaimu:') && v.q && !v.gone && v.due && v.due <= t && (mode === 'mix' || (mode === 'read' ? v.q.t === 'read' : v.q.t !== 'read'))).length;
    },
    record(e, ok) {
      if (!ok) { applyGrade(e.key, 'again', { q: e.item, gone: false }); return; }
      if (S.p[e.key]) { applyGrade(e.key, 'good'); if (S.p[e.key].b >= 3) S.p[e.key].gone = true; }
    },
    question(p) {
      const badge = `<span class="badge zm"><span class="ms">account_balance</span>財務諸表・${TYPES[p.t] || ''}</span>`;
      if (p.t === 'read') {
        return {
          type: 'choice', badges: badge,
          prompt: `<p class="zm-q">${esc(p.q)}</p>${sheets('both', [p.f1, p.f2])}`,
          opts: shuffle(p.opts.map((o, i) => ({ html: esc(o), ok: i === p.ok }))),
          explain: p.ex + `<div class="sec desc" style="margin-top:10px"><h4><span class="ms">lightbulb</span>読み方のコツ</h4><p>「率」と「日数」は売上の大きさに左右されないので、前期と比べやすい。増収でも利益率が落ちていないか、在庫や売掛金がふくらんでいないかを見る。</p></div>`,
        };
      }
      const m = M[p.t];
      return {
        type: 'number', calc: true, badges: badge,
        prompt: `<p class="zm-q">${esc(p.q)}</p>${sheets(m.sheet, [p.f])}`,
        answer: p.a, tol: p.tol, unit: p.unit,
        explain: `<div class="sec desc"><h4><span class="ms">functions</span>${esc(m.n)}</h4><p>${esc(m.f)} ＝ <b>${fmtV(p.a, m.d)}${m.u}</b></p></div>
          <div class="sec ov"><h4><span class="ms">visibility</span>ここから見えること</h4><p>${esc(m.what)}</p></div>`,
      };
    },
    label: p => p.t === 'read' ? '読み解き問題' : M[p.t]?.n || '',
    sub: p => p.t === 'read' ? p.opts[p.ok] : `答え ${fmtN(p.a)}${p.unit}`,
  });
})();
