/* 読書カード：Obsidianの読書ノートから作ったカード。
   中身はアプリのプログラムに入れず、ログインしたときに Supabase の md_books（本人しか読めない）から読み込んで、
   この端末の中だけに保存する。 */
(() => {
  const LS = 'mainichi-drill-books';
  let ITEMS = [], BY = new Map();
  function reload() {
    try { ITEMS = JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { ITEMS = []; }
    BY = new Map(ITEMS.map(x => [x.id, x]));
  }
  reload();
  document.addEventListener('md:books', reload);
  window.mdBooksSave = list => { localStorage.setItem(LS, JSON.stringify(list)); reload(); document.dispatchEvent(new CustomEvent('md:synced')); };
  window.mdBooksClear = () => { localStorage.removeItem(LS); reload(); };

  const defs = () => ITEMS.filter(x => x.t === 'def');
  const badge = x => `<span class="badge dk"><span class="ms">auto_stories</span>${esc(x.book)}</span>`;
  const defHTML = x => `<div class="ans-head"><p class="ans-term">${esc(x.kw)}</p><p class="hint">『${esc(x.book)}』</p></div>
    <div class="sec desc"><h4><span class="ms">description</span>著者の定義</h4><p>${esc(x.def)}</p></div>
    ${x.mine ? `<div class="sec ov"><h4><span class="ms">person</span>自分にとっての意味</h4><p>${esc(x.mine)}</p></div>` : ''}`;

  function prompt(x, mine) {
    return [
      'あなたは読書の学びを実生活に活かすコーチです。私は本で学んだ考え方を、自分の生活に当てはめる練習をしています。',
      '',
      `# 本\n『${x.book}』`,
      `# 問い\n${x.q}`,
      `# 本の考え方（私の読書ノートより）\n${x.ctx || '（なし）'}`,
      `# 私の答え\n${mine || '（未記入）'}`,
      '# 評価してほしい観点\n1. 本の考え方を正しく理解して使えているか\n2. だれが・いつ・何をするかまで具体的か\n3. 実際にやってみて、うまくいったか確かめられる形か',
      '# 返し方',
      '- 最初に10点満点の点数と、ひとことの総評',
      '- よかった点を1〜2つ、もっとよくする案を1〜2つ（具体例つき）',
      '- 本の考え方の理解でずれていたら、やさしく直して',
      '- やさしい日本語で短めに。そのあと私が返事をしたら、会話を続けてください。',
    ].join('\n');
  }

  MD.register({
    id: 'dokusho', name: '読書カード', short: '読書', icon: 'auto_stories', tone: 'dk',
    get desc() { return ITEMS.length ? `Obsidianの読書ノートから ${new Set(ITEMS.map(x => x.book)).size}冊・${ITEMS.length}枚（キーワードの定義と、生活に当てはめる問い）` : 'ログインすると、読書ノートから作ったカードが届きます（中身は本人しか見られません）'; },
    kind: 'srs',
    unit: '枚',
    modes: [
      { id: 'def', name: 'キーワード→定義', icon: 'style', type: 'flash' },
      { id: 'kw', name: '定義→キーワード', icon: 'quiz', type: 'choice' },
      { id: 'toi', name: '当てはめる問い', icon: 'edit_note', type: 'think' },
    ],
    key: (x, mode) => `dokusho:${mode === 'toi' ? 'toi' : mode === 'kw' ? 'kw' : 'def'}:${x.id}`,
    items: () => ITEMS,
    get: id => BY.get(id),
    filters: [
      { id: 'b', label: '本', type: 'chips', opts: () => [...new Set(ITEMS.map(x => x.book))].map(v => ({ v, l: v, n: ITEMS.filter(x => x.book === v).length })) },
    ],
    pool(mode, f) {
      const sel = f.b && f.b.length ? new Set(f.b) : null;
      return ITEMS.filter(x => (mode === 'toi' ? x.t === 'toi' : x.t === 'def') && (!sel || sel.has(x.book)));
    },
    question(x, mode) {
      if (mode === 'toi') {
        return {
          type: 'think', badges: badge(x), item: x,
          prompt: `<p class="q-desc" style="text-align:left">${esc(x.q)}</p>`,
          placeholder: '例）いつ・どこで・だれに・何をするか',
          model: x.ctx || '', points: ['本の考え方を正しく使えているか', 'いつ・だれに・何をするかまで具体的か', 'やったあとに、うまくいったか確かめられるか'],
          modelTitle: '本の考え方（読書ノートより）',
          claude: mine => prompt(x, mine),
        };
      }
      if (mode === 'kw') {
        const others = shuffle(defs().filter(o => o !== x)).sort((a, b) => (b.book === x.book) - (a.book === x.book)).slice(0, 3);
        return {
          type: 'choice', badges: badge(x), termOpts: true,
          prompt: `<p class="q-kind">この定義のキーワードは？</p><p class="q-desc">${esc(x.def)}</p>`,
          opts: shuffle([x, ...others]).map(o => ({ html: esc(o.kw), ok: o === x })),
          explain: defHTML(x),
        };
      }
      return {
        type: 'flash', badges: badge(x),
        front: `<div class="front-center"><p class="q-kind">著者はどう定義していた？</p><p class="q-term">${esc(x.kw)}</p><p class="hint">『${esc(x.book)}』</p></div>`,
        back: defHTML(x),
      };
    },
    label: x => x.t === 'def' ? x.kw : x.q,
    sub: x => x.book,
    detail: x => `<div class="q-meta">${badge(x)}</div>` + (x.t === 'def' ? defHTML(x) : `<p class="q-desc" style="text-align:left">${esc(x.q)}</p><div class="sec desc"><p style="white-space:pre-wrap">${esc(x.ctx || '')}</p></div>`),
    search: (x, q) => (x.book + ' ' + (x.kw || '') + ' ' + (x.def || '') + ' ' + (x.q || '')).toLowerCase().includes(q),
  });
})();
