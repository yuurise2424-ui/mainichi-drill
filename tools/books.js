/* 読書ノート（Obsidianの 読書/*.md）から、読書カードのデータを作る。
   中身は公開リポジトリには入れない。Supabase の md_books（本人しか読めない表）に入れる。

   使い方：
     node tools/books.js <読書フォルダ> > books.json         … カードをJSONで見る
     node tools/books.js <読書フォルダ> --sql <ユーザーID>   … md_books に入れるSQLを出す */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
if (!dir) { console.error('読書フォルダを指定してください'); process.exit(1); }
const sqlUid = process.argv[3] === '--sql' ? process.argv[4] : null;

const clean = s => String(s || '').replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '').trim();
const empty = s => !s || /^(要確認|不明|-|—)?$/.test(s.trim());

function section(md, re) {
  const lines = md.split(/\r?\n/);
  const i = lines.findIndex(l => /^##\s/.test(l) && re.test(l));
  if (i < 0) return [];
  const out = [];
  for (let j = i + 1; j < lines.length && !/^##\s/.test(lines[j]); j++) out.push(lines[j]);
  return out;
}
function info(md, key) {
  const m = md.match(new RegExp(`^-\\s*${key}：(.*)$`, 'm'));
  return m ? clean(m[1]) : '';
}

const cards = [];
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.md') || /README|テンプレート/.test(f)) continue;
  const md = fs.readFileSync(path.join(dir, f), 'utf8');
  const book = f.replace(/\.md$/, '');
  const summary = info(md, '一言サマリ');

  // 重要定義の表
  const defs = [];
  for (const l of section(md, /重要定義/)) {
    if (!/^\|/.test(l) || /^\|\s*-/.test(l) || /キーワード/.test(l)) continue;
    const c = l.split('|').slice(1, -1).map(clean);
    const [kw, def, , mine] = c;
    if (empty(kw) || empty(def)) continue;
    defs.push({ kw, def, mine: empty(mine) ? '' : mine });
  }
  for (const d of defs) cards.push({ id: `d:${book}:${d.kw}`, t: 'def', book, kw: d.kw, def: d.def, mine: d.mine });

  // 自分への問い
  const toi = info(md, '自分への問い');
  if (!empty(toi)) cards.push({ id: `q:${book}:toi`, t: 'toi', book, q: toi, ctx: summary || defs.slice(0, 3).map(d => `${d.kw}：${d.def}`).join('\n') });
  // 定義を自分の生活に当てはめる問い
  for (const d of defs) {
    cards.push({
      id: `a:${book}:${d.kw}`, t: 'toi', book,
      q: `『${book}』の「${d.kw}」。この考え方を、今週の自分の勉強・仕事・生活で使う場面を1つ、具体的に書いて。`,
      ctx: `${d.kw}：${d.def}${d.mine ? `\n（前に書いた自分にとっての意味：${d.mine}）` : ''}`,
    });
  }
}

if (sqlUid) {
  const q = s => `'${String(s).replace(/'/g, "''")}'`;
  const ids = cards.map(c => q(c.id)).join(',');
  console.log(`delete from md_books where user_id = ${q(sqlUid)}${ids ? ` and id not in (${ids})` : ''};`);
  if (cards.length) {
    console.log(`insert into md_books (user_id, id, data) values\n${cards.map(c => `(${q(sqlUid)}, ${q(c.id)}, ${q(JSON.stringify(c))}::jsonb)`).join(',\n')}\non conflict (user_id, id) do update set data = excluded.data, updated_at = now();`);
  }
} else {
  console.log(JSON.stringify(cards, null, 1));
}
console.error(`${cards.length}枚（定義 ${cards.filter(c => c.t === 'def').length}・問い ${cards.filter(c => c.t === 'toi').length}）`);
