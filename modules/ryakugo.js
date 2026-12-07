/* ビジネス略語（CTR・KPI・ROI など）：略語→意味、意味→略語の4択とカード */
(() => {
  const ITEMS = window.RYAKUGO.map((r, i) => ({ id: r[0], i, a: r[0], full: r[1], m: r[2], d: r[3], g: r[4] }));
  const BY = new Map(ITEMS.map(k => [k.id, k]));
  const FIELDS = ['広告', '経営', '財務', 'IT', '人事', '業務'];
  const FL = { 広告: '広告・マーケ', 経営: '経営・戦略', 財務: '財務・会計', IT: 'IT', 人事: '人事・組織', 業務: '仕事の略語' };

  function distractors(k) {
    const same = shuffle(ITEMS.filter(o => o !== k && o.g === k.g));
    const any = shuffle(ITEMS.filter(o => o !== k && o.g !== k.g));
    return same.concat(any).slice(0, 3);
  }
  const badge = k => `<span class="badge ab"><span class="ms">abc</span>略語・${FL[k.g]}</span>`;
  const answer = k => `<div class="ans-head"><p class="ans-term ab-word">${esc(k.a)}</p><p class="ab-full">${esc(k.full)}</p></div>
    <div class="sec desc"><h4><span class="ms">description</span>意味</h4><p>${esc(k.m)}</p></div>
    <div class="sec ov"><h4><span class="ms">lightbulb</span>ひとこと</h4><p>${esc(k.d)}</p></div>`;

  MD.register({
    id: 'ryakugo', name: 'ビジネス略語', short: '略語', icon: 'abc', tone: 'ab',
    desc: `CTR・KPI・ROIなど、仕事で飛び交う略語 ${ITEMS.length}語（広告・経営・財務・IT・人事）`,
    kind: 'srs',
    unit: '語',
    modes: [
      { id: 'ab2ja', name: '略語→意味', icon: 'east', type: 'choice' },
      { id: 'ja2ab', name: '意味→略語', icon: 'west', type: 'choice' },
      { id: 'flash', name: 'カード', icon: 'style', type: 'flash' },
    ],
    key: (k, mode) => `ryakugo:${mode === 'flash' ? 'ab2ja' : mode}:${k.id}`,
    items: () => ITEMS,
    get: id => BY.get(id),
    filters: [
      { id: 'g', label: '分野', type: 'chips', opts: () => FIELDS.map(v => ({ v, l: FL[v], n: ITEMS.filter(k => k.g === v).length })) },
    ],
    pool(mode, f) {
      const sel = f.g && f.g.length ? new Set(f.g) : null;
      return ITEMS.filter(k => !sel || sel.has(k.g));
    },
    question(k, mode) {
      if (mode === 'ja2ab') {
        return {
          type: 'choice', badges: badge(k), termOpts: true,
          prompt: `<p class="q-kind">これを表す略語は？</p><p class="q-desc">${esc(k.m)}</p><p class="hint" style="text-align:center">${esc(k.d)}</p>`,
          opts: shuffle([k, ...distractors(k)]).map(o => ({ html: `<span class="ab-word">${esc(o.a)}</span>`, ok: o === k })),
          explain: answer(k),
        };
      }
      if (mode === 'flash') {
        return {
          type: 'flash', badges: badge(k),
          front: `<div class="front-center"><p class="q-kind">この略語の意味は？</p><p class="q-term ab-word">${esc(k.a)}</p></div>`,
          back: answer(k),
        };
      }
      return {
        type: 'choice', badges: badge(k),
        prompt: `<p class="q-kind">この略語の意味は？</p><p class="q-term ab-word" style="text-align:center">${esc(k.a)}</p>`,
        opts: shuffle([k, ...distractors(k)]).map(o => ({ html: esc(o.m), ok: o === k })),
        explain: answer(k),
      };
    },
    label: k => `${k.a}（${k.m}）`,
    sub: k => k.full,
    detail: k => `<div class="q-meta">${badge(k)}</div>${answer(k)}`,
    search: (k, q) => (k.a + ' ' + k.full + ' ' + k.m + ' ' + k.d).toLowerCase().includes(q),
  });
})();
