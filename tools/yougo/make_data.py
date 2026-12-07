# cards.json → data.js（アプリ用のコンパクト配列）
import json
cards=json.load(open('cards.json'))
rows=[]
for c in cards:
    ip=c['ip'] or {}; sd=c['sd'] or {}
    rows.append([c['n'],c['e'],c['d'],c['o'],c['t'],c['r'],ip.get('f',''),ip.get('c',''),sd.get('s',''),sd.get('c','')])
js="/* 自動生成: tools/merge.py → tools/make_data.py */\n/* [用語, 英語, 説明, 全体像, 対比, 関連, ITパス分野, ITパスカテゴリ, 診断士科目, 診断士カテゴリ] */\nwindow.CARDS="+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+";\n"
open('../data.js','w').write(js)
print("data.js written:",len(rows),"cards")
