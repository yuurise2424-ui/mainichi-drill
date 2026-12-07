/* 思考トレーニング：フェルミ推定・ロジカルシンキング・なぜなぜ・抽象化／目的ドリブン
   書く問題は、お手本と見比べて自己採点。「Claudeで添削」で、問題・自分の答え・お手本・評価の観点を
   まとめた依頼文を Claude に渡せる。 */
(() => {
  const D = window.SHIKOU;
  const ITEMS = [
    ...D.fermi.map(x => ({ ...x, k: 'fermi' })),
    ...D.logic.map(x => ({ ...x, k: 'logic' })),
    ...D.naze.map(x => ({ ...x, k: 'naze' })),
    ...D.abst.map(x => ({ ...x, k: 'abst' })),
  ];
  const BY = new Map(ITEMS.map(x => [x.id, x]));
  const KN = { fermi: 'フェルミ推定', logic: 'ロジカルシンキング', naze: 'なぜなぜ', abst: '抽象化・目的' };
  const KI = { fermi: 'calculate', logic: 'account_tree', naze: 'help', abst: 'category' };
  const badge = x => `<span class="badge sk"><span class="ms">${KI[x.k]}</span>${KN[x.k]}${x.cat ? '・' + esc(x.cat) : ''}</span>`;

  // 依頼文（Claudeにそのまま貼れる）
  function prompt(kind, q, mine, model, points) {
    return [
      'あなたは、ビジネスの思考トレーニングのコーチです。次の問題への私の答えを添削してください。',
      '',
      `# 問題の種類\n${kind}`,
      `# 問題\n${q}`,
      `# 私の答え\n${mine || '（未記入）'}`,
      `# アプリのお手本（参考。これと違っても、筋が通っていれば認めてください）\n${model}`,
      `# 評価してほしい観点\n${points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
      '# 返し方',
      '- 最初に10点満点の点数と、ひとことの総評',
      '- よかった点を2つ、直すともっとよくなる点を2つ（具体的に、言いかえ例つきで）',
      '- 最後に、次に考えると力がつく問いを1つ',
      '- やさしい日本語で、短めに。そのあと私が返事をしたら、会話を続けてください。',
    ].join('\n');
  }
  const FERMI_POINTS = [
    '分け方（式）が、モレやダブりなく答えにつながっているか',
    'それぞれの数字の置き方に、納得できる理由があるか',
    'ほかの分け方で確かめたり、答えの大きさを常識と比べたりしているか',
    '実際の値とずれた場合、どの前提がずれの原因かを説明できるか',
  ];

  MD.register({
    id: 'shikou', name: '思考トレーニング', short: '思考', icon: 'psychology', tone: 'sk',
    desc: `フェルミ推定 ${D.fermi.length}問・ロジカル ${D.logic.length}問・なぜなぜ ${D.naze.length}問・抽象化 ${D.abst.length}問。書いた答えはClaudeで添削できる`,
    kind: 'srs',
    unit: '問',
    modes: [
      { id: 'mix', name: 'ミックス', icon: 'shuffle', type: 'mix' },
      { id: 'fermi', name: 'フェルミ推定', icon: 'calculate', type: 'fermi' },
      { id: 'logic', name: 'ロジカル4択', icon: 'account_tree', type: 'choice' },
      { id: 'naze', name: 'なぜなぜ', icon: 'help', type: 'think' },
      { id: 'abst', name: '抽象化・目的', icon: 'category', type: 'think' },
    ],
    key: x => `shikou:${x.id}`,
    items: () => ITEMS,
    get: id => BY.get(id),
    filters: [],
    pool: mode => ITEMS.filter(x => mode === 'mix' || x.k === mode),
    question(x) {
      if (x.k === 'logic') {
        return {
          type: 'choice', badges: badge(x),
          prompt: `<p class="q-desc" style="text-align:left">${esc(x.q)}</p>`,
          opts: shuffle(x.opts.map((o, i) => ({ html: esc(o), ok: i === 0 }))),
          explain: `<div class="sec desc"><h4><span class="ms">lightbulb</span>考え方</h4><p>${esc(x.ex)}</p></div>`,
        };
      }
      if (x.k === 'fermi') {
        return {
          type: 'fermi', badges: badge(x), item: x,
          claude: (mine) => prompt('フェルミ推定', x.q, mine,
            `答えの目安：${fmtBig(x.ref)}${x.unit}（${x.refNote.replace(/。$/, "")}）\nお手本の分け方の例：\n` +
            x.splits.map(s => `・${s.n}：` + s.f.map((f, i) => `${i ? (f[3] ? ' ÷ ' : ' × ') : ''}${f[0]}（${fmtBig(f[1])}${f[2]}）`).join('') + ` ＝ 約${fmtBig(fermiCalc(s.f.map(f => f[1]), s.f))}${x.unit}`).join('\n'),
            FERMI_POINTS),
        };
      }
      const kind = x.k === 'naze' ? 'なぜなぜ分析（原因を掘り下げる）' : x.cat === '目的ドリブン' ? '目的ドリブン（目的→目標→手段）' : x.cat === '具体化' ? '具体化（法則を具体例に落とす）' : '抽象化（共通点を一言で言う）';
      return {
        type: 'think', badges: badge(x), item: x,
        prompt: `<p class="q-desc" style="text-align:left">${esc(x.q)}</p>${x.k === 'naze' ? '<p class="hint">「なぜ？」を3回以上くり返して、原因を木のように書き出そう。</p>' : ''}`,
        placeholder: x.k === 'naze' ? '例）\n・○○だから\n　└ なぜ？→ ○○\n　　└ なぜ？→ ○○' : x.cat === '目的ドリブン' ? '目的：\n目標：\n手段：' : 'ここに書く',
        model: x.model, points: x.points,
        claude: (mine) => prompt(kind, x.q, mine, x.model, x.points),
      };
    },
    label: x => x.q,
    sub: x => KN[x.k] + (x.cat ? '・' + x.cat : ''),
    detail: x => `<div class="q-meta">${badge(x)}</div><p class="q-desc" style="text-align:left">${esc(x.q)}</p>` +
      (x.k === 'logic' ? `<div class="sec desc"><h4><span class="ms">check</span>答え</h4><p>${esc(x.opts[0])}</p><p>${esc(x.ex)}</p></div>`
        : x.k === 'fermi' ? `<div class="sec desc"><h4><span class="ms">flag</span>目安</h4><p>${fmtBig(x.ref)}${esc(x.unit)}（${esc(x.refNote)}）</p></div>`
        : `<div class="sec desc"><h4><span class="ms">lightbulb</span>お手本</h4><p style="white-space:pre-wrap">${esc(x.model)}</p></div>`),
    search: (x, q) => (x.q + ' ' + (x.cat || '') + ' ' + KN[x.k]).toLowerCase().includes(q),
  });
})();
