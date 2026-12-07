/* 英単語（TOEIC 600〜730 くらいのビジネス単語）：英→日・日→英の4択、カード */
(() => {
  // [英単語, 品詞, 意味, 例文(英), 例文(日)]
  const LV2 = window.EIGO.findIndex(r => r[0] === 'acquisition');
  const ITEMS = window.EIGO.map((r, i) => ({ id: r[0] + '_' + r[1], i, w: r[0], pos: r[1], m: r[2], ex: r[3] || '', exj: r[4] || '', lv: LV2 >= 0 && i >= LV2 ? 2 : 1 }));
  const BY = new Map(ITEMS.map(k => [k.id, k]));
  const POS = { n: '名', v: '動', adj: '形', adv: '副', ph: '句' };

  function speak(text) {
    try {
      if (!('speechSynthesis' in window)) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = .92;
      const v = speechSynthesis.getVoices().find(v => /en[-_]US/i.test(v.lang));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* 読み上げなし */ }
  }
  window.mdSpeak = speak;

  function distractors(k, field) {
    const same = shuffle(ITEMS.filter(o => o !== k && o.pos === k.pos && o[field] !== k[field]));
    const any = shuffle(ITEMS.filter(o => o !== k && o[field] !== k[field]));
    const out = [];
    for (const o of same.concat(any)) { if (out.length >= 3) break; if (!out.includes(o)) out.push(o); }
    return out;
  }
  const badge = k => `<span class="badge en"><span class="ms">translate</span>英単語・${POS[k.pos] || ''}</span>`;
  const sayBtn = w => `<button class="icon-btn tonal ripple say" data-say="${esc(w)}" aria-label="発音を聞く"><span class="ms">volume_up</span></button>`;
  const exHTML = k => k.ex ? `<div class="sec ov"><h4><span class="ms">format_quote</span>例文</h4><p class="en-ex">${esc(k.ex)}</p>${k.exj ? `<p class="en-exj">${esc(k.exj)}</p>` : ''}</div>` : '';
  const answer = k => `<div class="ans-head en-head"><div><p class="ans-term en-word">${esc(k.w)}</p><p class="ans-en">${POS[k.pos] ? POS[k.pos] + '詞' : ''}</p></div>${sayBtn(k.w)}</div>
    <div class="sec desc"><h4><span class="ms">description</span>意味</h4><p>${esc(k.m)}</p></div>${exHTML(k)}`;

  MD.register({
    id: 'eigo', name: '英単語', short: '英単語', icon: 'translate', tone: 'en',
    desc: `ビジネス英単語 ${ITEMS.length}語（TOEIC 600〜730）`,
    kind: 'srs',
    unit: '語',
    modes: [
      { id: 'en2ja', name: '英→日', icon: 'east', type: 'choice' },
      { id: 'ja2en', name: '日→英', icon: 'west', type: 'choice' },
      { id: 'flash', name: 'カード', icon: 'style', type: 'flash' },
    ],
    key: (k, mode) => `eigo:${mode === 'flash' ? 'en2ja' : mode}:${k.id}`,
    items: () => ITEMS,
    get: id => BY.get(id),
    filters: [
      { id: 'lv', label: 'レベル', type: 'chips', opts: () => [{ v: 1, l: '600点', n: ITEMS.filter(k => k.lv === 1).length }, { v: 2, l: '730点', n: ITEMS.filter(k => k.lv === 2).length }] },
    ],
    pool(mode, f) {
      const sel = f.lv && f.lv.length ? new Set(f.lv) : null;
      return ITEMS.filter(k => !sel || sel.has(k.lv));
    },
    question(k, mode) {
      if (mode === 'ja2en') {
        return {
          type: 'choice', badges: badge(k), termOpts: true,
          prompt: `<p class="q-kind">この意味の英単語は？</p><p class="q-desc">${esc(k.m)}</p>`,
          opts: shuffle([k, ...distractors(k, 'w')]).map(o => ({ html: `<span class="en-word">${esc(o.w)}</span>`, ok: o === k })),
          explain: answer(k), speakAfter: k.w,
        };
      }
      if (mode === 'flash') {
        return {
          type: 'flash', badges: badge(k), speakFront: k.w,
          front: `<div class="front-center"><p class="q-kind">この英単語の意味は？</p><div class="en-q"><p class="q-term en-word">${esc(k.w)}</p>${sayBtn(k.w)}</div></div>`,
          back: answer(k),
        };
      }
      return {
        type: 'choice', badges: badge(k), speakFront: k.w,
        prompt: `<p class="q-kind">この英単語の意味は？</p><div class="en-q"><p class="q-term en-word">${esc(k.w)}</p>${sayBtn(k.w)}</div>`,
        opts: shuffle([k, ...distractors(k, 'm')]).map(o => ({ html: esc(o.m), ok: o === k })),
        explain: answer(k),
      };
    },
    label: k => k.w,
    sub: k => k.m,
    detail: k => `<div class="q-meta">${badge(k)}</div>${answer(k)}`,
    search: (k, q) => (k.w + ' ' + k.m).toLowerCase().includes(q),
  });
})();
