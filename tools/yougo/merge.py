# -*- coding: utf-8 -*-
# ITパス(375) と 診断士(新規＋流用) を統合し、試験タグを付けて data.js を出力
import json, importlib

ip = json.load(open('ip_enriched.json'))          # [cat,name,en,desc,ov,con,rel]
base = {r[1]: r for r in json.load(open('enriched.json'))}  # 基本情報版474語

IP_FIELD = {}
STRAT = ["企業活動","会計・財務","業務分析・意思決定","経営戦略","マーケティング","システム戦略・業務改革",
         "ソリューション・クラウド","先端IT・ビジネスモデル","法務","標準化"]
MANAGE = ["開発技術","開発手法","プロジェクトマネジメント","サービスマネジメント","システム監査"]
def ip_field(cat):
    if cat in STRAT: return "ストラテジ系"
    if cat in MANAGE: return "マネジメント系"
    return "テクノロジ系"

# ITパスのカテゴリ → 診断士の科目
CAT2SD = {
 "企業活動":"企業経営理論","会計・財務":"財務・会計","業務分析・意思決定":"運営管理",
 "経営戦略":"企業経営理論","マーケティング":"企業経営理論","法務":"経営法務","標準化":"運営管理",
}
# 個別の上書き（科目の振り分けを細かく）
OVERRIDE = {
 "単回帰分析":"経営情報システム","デシジョンツリー":"経営情報システム","線形計画法":"運営管理",
 "バナー広告":"経営情報システム","リスティング広告":"経営情報システム","SEM":"経営情報システム",
 "アフィリエイト":"経営情報システム","O2O":"経営情報システム","オムニチャネル":"企業経営理論",
 "労働基準法":"企業経営理論","労働者派遣法":"企業経営理論",
 "個人情報保護法":"経営情報システム","不正アクセス禁止法":"経営情報システム",
 "SCM":"運営管理","BCP":"中小企業経営・政策","PERT":"運営管理","期待値":"財務・会計",
}
# 診断士では出題がほぼない（ITパス固有）とみなす語
IP_ONLY = {"マイナンバー","プロバイダ責任制限法","サイバーセキュリティ基本法","論理演算","変数","関数","配列",
 "スタック","キュー","線形探索","2分探索","整列","フローチャート","アルゴリズム","テザリング","USBメモリ",
 "ワークライフバランス","ダイバーシティ","CSR調達","SDGs","ドローン","MaaS","5G","Wi-Fi","bps",
 "アンチウイルスソフト","ハルシネーション","プロンプト","デジタルディバイド","黒字倒産","CEO","CIO"}

cards = {}   # name -> card
order = []
def add(card):
    n = card["n"]
    if n in cards:
        c = cards[n]
        if card.get("ip") and not c.get("ip"): c["ip"] = card["ip"]
        if card.get("sd") and not c.get("sd"): c["sd"] = card["sd"]
        return
    cards[n] = card; order.append(n)

# 1) ITパス
for cat, n, en, d, o, t, r in ip:
    sd = None
    if n not in IP_ONLY:
        subj = OVERRIDE.get(n) or CAT2SD.get(cat) or "経営情報システム"
        sd = {"s": subj, "c": cat}
    add({"n":n,"e":en,"d":d,"o":o,"t":t,"r":r,"ip":{"f":ip_field(cat),"c":cat},"sd":sd})

# 2) 診断士 新規（6科目分）
sd_order = ["経済学・経済政策","財務・会計","企業経営理論","運営管理","経営法務","経営情報システム","中小企業経営・政策"]
for mod in ["sd1_keizai","sd2_zaimu","sd3_keiei","sd4_unei","sd5_houmu","sd7_chusho"]:
    m = importlib.import_module(mod)
    for cat, d in m.CATS:
        for n,(en,desc,o,t,r) in d.items():
            add({"n":n,"e":en,"d":desc,"o":o,"t":t,"r":r,"ip":None,"sd":{"s":m.SUBJECT,"c":cat}})

# 3) 経営情報システム：基本情報版データから診断士向けに流用（ITパスに無いもの）
SD_IS_PICK = [
 ("データ活用", ["DWH","データマート" if "データマート" in base else "DM","OLAP","BI","データマイニング","データレイク","半構造化データ"]),
 ("システム構成", ["3層アーキテクチャ","RAID","ミラーリング","ストライピング","NAS","SAN","ロールバック","ロールフォワード","差分バックアップ","増分バックアップ"]),
 ("開発・見積もり", ["E-R図","DFD","ファンクションポイント法","COCOMO","類推法","EVMS","CMMI"]),
 ("統計・分析", ["検定","t検定","カイ二乗検定","分散分析","有意水準","重回帰分析","主成分分析","判別分析","クラスター分析"]),
]
for cat, names in SD_IS_PICK:
    for n in names:
        if n not in base:
            print("WARN not in base:", n); continue
        _, nm, en, d, o, t, r = base[n]
        add({"n":nm,"e":en,"d":d,"o":o,"t":t,"r":r,"ip":None,"sd":{"s":"経営情報システム","c":cat}})

out = [cards[n] for n in order]

# 統計
from collections import Counter
both = sum(1 for c in out if c["ip"] and c["sd"])
ipo  = sum(1 for c in out if c["ip"] and not c["sd"])
sdo  = sum(1 for c in out if c["sd"] and not c["ip"])
print("総カード:",len(out)," 共通:",both," ITパスのみ:",ipo," 診断士のみ:",sdo)
print("診断士 科目別:", Counter(c["sd"]["s"] for c in out if c["sd"]))
print("ITパス 分野別:", Counter(c["ip"]["f"] for c in out if c["ip"]))
bad=[c["n"] for c in out if not c["d"]]
print("説明なし:",bad)

json.dump(out, open('cards.json','w'), ensure_ascii=False)
