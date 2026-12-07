/* ビジネス漢字：読み（4択）と書き（画面に指で書いて自己採点） */
(() => {
  // [熟語, 読み, 意味, よくある読み間違い(/区切り), レベル1-3]
  const ITEMS = window.KANJI.map((r, i) => ({ id: r[0], i, w: r[0], r: r[1], m: r[2], x: r[3] ? r[3].split('/') : [], lv: r[4] || 1 }));
  const BY = new Map(ITEMS.map(k => [k.id, k]));
  const LV = { 1: '基本', 2: '頻出', 3: '難読' };

  function readOpts(k) {
    const out = [k.r];
    for (const x of k.x) if (out.length < 4 && !out.includes(x)) out.push(x);
    const len = k.r.length;
    const near = shuffle(ITEMS.filter(o => o !== k && Math.abs(o.r.length - len) <= 1 && o.r[0] === k.r[0]));
    const any = shuffle(ITEMS.filter(o => o !== k && Math.abs(o.r.length - len) <= 1));
    for (const o of near.concat(any)) { if (out.length >= 4) break; if (!out.includes(o.r)) out.push(o.r); }
    return shuffle(out);
  }
  const badge = k => `<span class="badge kj"><span class="ms">edit_note</span>ビジネス漢字・${LV[k.lv]}</span>`;
  const answer = k => `<div class="kj-answer"><p class="kj-word">${esc(k.w)}</p><p class="kj-read">${esc(k.r)}</p></div>
    <div class="sec desc"><h4><span class="ms">description</span>意味</h4><p>${esc(k.m)}</p></div>
    ${k.x.length ? `<div class="sec con"><h4><span class="ms">warning</span>よくある間違い</h4><p>${k.x.map(esc).join('、')} ではない</p></div>` : ''}`;

  MD.register({
    id: 'kanji', name: 'ビジネス漢字', short: '漢字', icon: 'edit_note', tone: 'kj',
    desc: `仕事でよく使う漢字 ${ITEMS.length}語（読み・書き）`,
    kind: 'srs',
    unit: '語',
    modes: [
      { id: 'read', name: '読み', icon: 'menu_book', type: 'choice' },
      { id: 'write', name: '書き', icon: 'draw', type: 'write' },
    ],
    key: (k, mode) => `kanji:${mode}:${k.id}`,
    items: () => ITEMS,
    get: id => BY.get(id),
    filters: [
      { id: 'lv', label: 'レベル', type: 'chips', opts: () => [1, 2, 3].map(v => ({ v, l: LV[v], n: ITEMS.filter(k => k.lv === v).length })) },
    ],
    pool(mode, f) {
      const sel = f.lv && f.lv.length ? new Set(f.lv) : null;
      return ITEMS.filter(k => !sel || sel.has(k.lv));
    },
    question(k, mode) {
      if (mode === 'write') {
        return {
          type: 'write', badges: badge(k), cells: k.w.length,
          prompt: `<p class="q-kind">漢字で書こう</p><p class="kj-q-read">${esc(k.r)}</p><p class="kj-q-mean">${esc(k.m)}</p>`,
          answerText: k.w,
          explain: answer(k),
        };
      }
      return {
        type: 'choice', badges: badge(k), termOpts: true,
        prompt: `<p class="q-kind">正しい読みは？</p><p class="kj-q-word">${esc(k.w)}</p>`,
        opts: readOpts(k).map(r => ({ html: esc(r), ok: r === k.r })),
        explain: answer(k),
      };
    },
    label: k => `${k.w}（${k.r}）`,
    sub: k => k.m,
    detail: k => `<div class="q-meta">${badge(k)}</div>${answer(k)}`,
    search: (k, q) => (k.w + ' ' + k.r + ' ' + k.m).toLowerCase().includes(q),
  });
})();
