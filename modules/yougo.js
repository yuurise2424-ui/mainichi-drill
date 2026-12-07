/* 資格・IT用語（中小企業診断士 × ITパスポート 661語）
   元の「用語ドリル」のデータと間隔反復をそのまま引き継ぐ */
(() => {
  const CARDS = window.CARDS.map((r, i) => ({ id: r[0], i, n: r[0], e: r[1], d: r[2], o: r[3], t: r[4], r: r[5], ipf: r[6], ipc: r[7], sds: r[8], sdc: r[9] }));
  const BY = new Map(CARDS.map(c => [c.n, c]));
  const IP_FIELDS = ['ストラテジ系', 'マネジメント系', 'テクノロジ系'];
  const SD_SUBJECTS = ['経済学・経済政策', '財務・会計', '企業経営理論', '運営管理', '経営法務', '経営情報システム', '中小企業経営・政策'];
  const SD_SHORT = { '経済学・経済政策': '経済', '財務・会計': '財務', '企業経営理論': '企業経営', '運営管理': '運営', '経営法務': '法務', '経営情報システム': '経営情報', '中小企業経営・政策': '中小' };

  function maskTerm(text, c) {
    let names = [c.n];
    const m1 = c.n.match(/^(.+?)[（(]/); if (m1) names.push(m1[1]);
    const m2 = c.n.match(/[（(](.+?)[）)]/); if (m2) names.push(m2[1]);
    if (c.n.includes('・')) c.n.split('・').forEach(x => names.push(x));
    names = [...new Set(names.map(s => s.trim()))].filter(x => x.length >= 2).sort((a, b) => b.length - a.length);
    for (const n of names) text = text.split(n).join('〇〇');
    return text;
  }
  function badges(c) {
    let h = '';
    if (c.ipf) h += `<span class="badge ip"><span class="ms">computer</span>ITパス・${esc(c.ipf.replace('系', ''))}</span>`;
    if (c.sds) h += `<span class="badge sd"><span class="ms">business_center</span>診断士・${esc(SD_SHORT[c.sds])}</span>`;
    return h;
  }
  function splitTop(s, sep) {
    const out = []; let depth = 0, cur = '';
    for (const ch of s) {
      if (ch === '（' || ch === '(') depth++;
      if (ch === '）' || ch === ')') depth = Math.max(0, depth - 1);
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out.map(x => x.trim()).filter(Boolean);
  }
  function itemHTML(x) {
    const m = x.match(/^(.+?)（＝(.+)）\s*$/s);
    return m ? `<b>${esc(m[1])}</b>：${esc(m[2])}` : esc(x);
  }
  function sections(c, { desc = true } = {}) {
    let h = '';
    if (desc) h += `<div class="sec desc"><h4><span class="ms">description</span>説明</h4><p>${esc(c.d)}</p></div>`;
    if (c.o) h += `<div class="sec ov"><h4><span class="ms">account_tree</span>全体像・位置づけ</h4><p>${esc(c.o)}</p></div>`;
    if (c.t) {
      const parts = splitTop(c.t, '↔');
      const left = splitTop((parts[0] || '').replace(/）\//g, '）／'), '／');
      const right = parts.slice(1).join(' ↔ ');
      h += `<div class="sec con"><h4><span class="ms">compare_arrows</span>対比</h4><ul>${left.map(x => `<li>${itemHTML(x)}</li>`).join('')}</ul>${right ? `<span class="vs">${esc(right)}</span>` : ''}</div>`;
    }
    if (c.r) {
      const items = splitTop(c.r.replace(/）\//g, '）／'), '／');
      h += `<div class="sec rel"><h4><span class="ms">link</span>関連</h4><ul>${items.map(x => `<li>${itemHTML(x)}</li>`).join('')}</ul></div>`;
    }
    return h;
  }
  function distractors(c, k = 3) {
    const same = x => x.n !== c.n;
    const byCat = CARDS.filter(x => same(x) && ((c.ipc && x.ipc === c.ipc) || (c.sdc && x.sdc === c.sdc)));
    const bySubj = CARDS.filter(x => same(x) && ((c.ipf && x.ipf === c.ipf) || (c.sds && x.sds === c.sds)));
    const picked = [];
    for (const src of [shuffle(byCat), shuffle(bySubj), shuffle(CARDS.filter(same))])
      for (const x of src) { if (picked.length >= k) break; if (!picked.includes(x)) picked.push(x); }
    return picked;
  }
  const head = c => `<div class="ans-head"><p class="ans-term">${esc(c.n)}</p>${c.e ? `<p class="ans-en">${esc(c.e)}</p>` : ''}</div>`;

  MD.register({
    id: 'yougo', name: '資格・IT用語', short: '用語', icon: 'business_center', tone: 'sd',
    desc: '中小企業診断士とITパスポートの用語 661語',
    kind: 'srs',
    unit: '語',
    modes: [
      { id: 'flash', name: 'カード', icon: 'style', type: 'flash' },
      { id: 'quiz', name: '4択', icon: 'quiz', type: 'choice' },
    ],
    // 用語はカードと4択で記録を共通にする（元のアプリと同じ）
    key: (c) => 'yougo:' + c.n,
    items: () => CARDS,
    get: id => BY.get(id),
    filters: [
      { id: 'exam', label: '試験', type: 'seg', opts: [{ v: 'both', l: '両方' }, { v: 'ip', l: 'ITパス' }, { v: 'sd', l: '診断士' }], def: 'both' },
      {
        id: 'cats', label: '分野・科目', type: 'chips', dep: 'exam',
        opts: f => {
          const ex = f.exam || 'both';
          const o = [];
          if (ex !== 'sd') IP_FIELDS.forEach(x => o.push({ v: 'ipf:' + x, l: 'ITパス・' + x.replace('系', ''), n: CARDS.filter(c => c.ipf === x).length }));
          if (ex !== 'ip') SD_SUBJECTS.forEach(x => o.push({ v: 'sd:' + x, l: SD_SHORT[x], n: CARDS.filter(c => c.sds === x).length }));
          return o;
        },
      },
    ],
    pool(mode, f) {
      const ex = f.exam || 'both';
      const sel = f.cats && f.cats.length ? new Set(f.cats) : null;
      return CARDS.filter(c => {
        if (ex === 'ip' && !c.ipf) return false;
        if (ex === 'sd' && !c.sds) return false;
        if (!sel) return true;
        return (c.ipf && sel.has('ipf:' + c.ipf)) || (c.sds && sel.has('sd:' + c.sds));
      });
    },
    question(c, mode) {
      if (mode === 'quiz') {
        const opts = shuffle([c, ...distractors(c)]).map(x => ({ html: esc(x.n), ok: x === c }));
        return {
          type: 'choice', badges: badges(c), termOpts: true,
          prompt: `<p class="q-kind">この説明にあたる用語は？</p><p class="q-desc">${esc(maskTerm(c.d, c))}</p>`,
          opts, explain: head(c) + sections(c),
        };
      }
      const dir = Math.random() < .5 ? 'term' : 'desc';
      const front = dir === 'term'
        ? `<div class="front-center"><p class="q-kind">この用語の意味は？</p><p class="q-term">${esc(c.n)}</p>${c.e ? `<p class="q-en">${esc(c.e)}</p>` : ''}</div>`
        : `<div class="front-center"><p class="q-kind">この説明にあたる用語は？</p><p class="q-desc">${esc(maskTerm(c.d, c))}</p></div>`;
      return { type: 'flash', badges: badges(c), front, back: head(c) + sections(c) };
    },
    label: c => c.n,
    sub: c => c.d,
    detail: c => `<div class="q-meta">${badges(c)}</div>${head(c)}${sections(c)}`,
    search: (c, q) => (c.n + ' ' + c.e + ' ' + c.d).toLowerCase().includes(q),
  });
})();
