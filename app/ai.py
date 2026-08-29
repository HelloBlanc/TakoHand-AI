"""AI 记账对话核心逻辑(从 frontend/src/utils/llm.ts 平移)。

流程:知识库/关键词快速记账 → system prompt(分类+消费统计+预算 RAG 注入)→ DeepSeek → JSON 校验/兜底问卷。
"""
import json
import os
import re
import threading
import time
from datetime import datetime

import httpx
from sqlalchemy.orm import Session

from . import services
from .categories import find_category, load_categories

DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions"
DEEPSEEK_PING_URL = "https://api.deepseek.com/"
MODEL = "deepseek-chat"
TEMPERATURE = 0.2
MAX_TOKENS = 1024

MAX_CONTEXT_MESSAGES = 20   # 发给 LLM 的历史窗口(约 10 轮)
MAX_RETRIES = 2             # 额外重试次数(共 1+2 次,间隔 1s/2s)
LLM_TIMEOUT_SECONDS = 60.0  # 单次请求总超时,对应原前端 AbortController 60s
PING_TIMEOUT_SECONDS = 8.0

# 全局锁:串行化整个对话处理,防 SQLite 并发读写 llm_history 竞态,也防打爆 DeepSeek 限流
_CHAT_LOCK = threading.Lock()


def get_api_key() -> str | None:
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    return key or None


def today_str() -> str:
    return datetime.now().strftime("%Y-%m-%d")


# ====== 正则(照 llm.ts 平移) ======

_QUICK_RECORD_GUARD = re.compile(r"[?？]|吗|呢|多少|查询|查一下|看看|统计|汇总|预算|分配|制定|怎么|为什么")
_INCOME_WORDS = re.compile(r"赚了|工资|发工资|卖了?|出售|收到|奖金|报销|退款|家教|兼职|副业|打工|接单|外快|收入|到账|转入|转账.*我|领取")
_AMOUNT_RE = re.compile(r"(\d+(?:\.\d+)?)")
_JSON_BLOCK_RE = re.compile(r"\{[\s\S]*\}")
_APOLOGY_RE = re.compile(r"抱歉|不理解|没理解|无法识别|听不懂")

# 顺序即优先级:具体关键词在前,泛化的"买了/花了"兜底放最后
AUTO_EXPENSE_MAP: list[tuple[re.Pattern, tuple[str, str]]] = [
    (re.compile(r"早餐|早饭|早点", re.IGNORECASE), ("food", "breakfast")),
    (re.compile(r"晚餐|晚饭|夜宵|宵夜", re.IGNORECASE), ("food", "dinner")),
    (re.compile(r"聚餐|请客|下馆子|火锅|烧烤|麻辣烫|小龙虾|烤鱼|串串|大排档", re.IGNORECASE), ("food", "dining_out")),
    (re.compile(r"外卖", re.IGNORECASE), ("food", "takeout")),
    (re.compile(r"午餐|午饭|中饭|吃饭|吃面|面条|米饭|快餐|食堂|盒饭|自助|盖饭|米线", re.IGNORECASE), ("food", "lunch")),
    (re.compile(r"蔬菜|白菜|青菜|菠菜|芹菜|韭菜|萝卜|胡萝卜|土豆|番茄|西红柿|黄瓜|茄子|辣椒|豆角|豆腐|洋葱|大蒜|姜|葱|西兰花|花菜|冬瓜|南瓜|苦瓜|丝瓜|蘑菇|香菇|金针菇|玉米|红薯|山药|莲藕|豆芽", re.IGNORECASE), ("food", "vegetables")),
    (re.compile(r"水果|西瓜|苹果|香蕉|橘子|橙子|葡萄|草莓|桃子|梨|芒果|菠萝|榴莲|樱桃|蓝莓|猕猴桃|柚子|火龙果|柠檬|哈密瓜|木瓜|荔枝|龙眼|山竹|枇杷|甘蔗|枣|柿子|李子|杏|杨梅|桑葚|百香果|番石榴|椰子|牛油果|无花果", re.IGNORECASE), ("food", "fruits")),
    (re.compile(r"零食|巧克力|薯片|饼干|糖果|坚果|瓜子|花生|爆米花|话梅|蜜饯|肉干|豆干|海苔|辣条|奶茶|咖啡|饮料|面包|蛋糕|甜品|冰淇淋|雪糕|冰棍|酸奶|果冻|布丁|泡芙|蛋挞|甜甜圈|铜锣烧|干脆面|鸡爪|鸭脖|鸭舌|牛肉干|猪肉脯|鱿鱼丝|小鱼干|薯条|虾条|仙贝|雪饼", re.IGNORECASE), ("food", "snacks")),
    (re.compile(r"买菜|食材|调料|猪肉|牛肉|羊肉|鸡肉|鸭肉|海鲜|鱼虾|酱油|醋|盐|糖|味精|料酒|豆瓣酱|食用油|大米|面粉", re.IGNORECASE), ("food", "groceries")),
    (re.compile(r"机票|航班|飞机票", re.IGNORECASE), ("transport", "flight")),
    (re.compile(r"高铁|火车|动车|车票|火车票", re.IGNORECASE), ("transport", "train")),
    (re.compile(r"打车|滴滴|网约车|出租车|的士", re.IGNORECASE), ("transport", "ride_hailing")),
    (re.compile(r"加油|油费|充电桩|充电费", re.IGNORECASE), ("transport", "fuel_charging")),
    (re.compile(r"停车|过路费|高速费", re.IGNORECASE), ("transport", "parking")),
    (re.compile(r"保养|洗车|修车", re.IGNORECASE), ("transport", "car_maintenance")),
    (re.compile(r"地铁|公交|巴士", re.IGNORECASE), ("transport", "public_transit")),
    (re.compile(r"牙刷|牙膏|毛巾|洗发水|护发素|沐浴露|洗衣液|洗洁精|纸巾|卫生纸|垃圾袋|肥皂|消毒液|洗手液", re.IGNORECASE), ("shopping", "daily_necessities")),
    (re.compile(r"手机|电脑|笔记本|平板|耳机|充电器|充电宝|数据线|U盘|鼠标|键盘|显示器|硬盘|内存|相机|无人机|眼镜", re.IGNORECASE), ("shopping", "electronics")),
    (re.compile(r"冰箱|洗衣机|电视|空调|微波炉|电饭煲|烤箱|吸尘器|热水器", re.IGNORECASE), ("shopping", "appliances")),
    (re.compile(r"床单|被套|枕头|餐具|收纳|拖把|扫把|水杯|保温杯", re.IGNORECASE), ("shopping", "home_goods")),
    (re.compile(r"猫粮|狗粮|猫砂|宠物|猫罐头|猫条", re.IGNORECASE), ("shopping", "pet_supplies")),
    (re.compile(r"衣服|裤子|裙子|鞋|帽子|围巾|袜子|T恤|衬衫|外套|羽绒|内衣|买包|包包|皮包|背包|挎包", re.IGNORECASE), ("clothing_beauty", "clothing_shoes")),
    (re.compile(r"化妆|口红|粉底|眼影|腮红|眉笔|洗面奶|护肤品|面膜|精华|面霜|水乳|防晒|香水", re.IGNORECASE), ("clothing_beauty", "skincare_makeup")),
    (re.compile(r"首饰|项链|戒指|耳环|手链|手表", re.IGNORECASE), ("clothing_beauty", "accessories")),
    (re.compile(r"理发|烫发|染发|美甲|美发", re.IGNORECASE), ("clothing_beauty", "hair_beauty")),
    (re.compile(r"房租|房贷|租金", re.IGNORECASE), ("housing", "rent_mortgage")),
    (re.compile(r"水费|电费|燃气|煤气|水电", re.IGNORECASE), ("housing", "utilities")),
    (re.compile(r"物业", re.IGNORECASE), ("housing", "property_fee")),
    (re.compile(r"维修|装修|水管|疏通|补漏", re.IGNORECASE), ("housing", "repair_renovation")),
    (re.compile(r"家具|家装|窗帘", re.IGNORECASE), ("housing", "home_furnishing")),
    (re.compile(r"挂号|门诊|看病|医院|诊所", re.IGNORECASE), ("healthcare", "clinic")),
    (re.compile(r"体检", re.IGNORECASE), ("healthcare", "checkup")),
    (re.compile(r"牙疼|牙科|拔牙|补牙|洗牙|看牙|眼科|视力", re.IGNORECASE), ("healthcare", "dental_eye")),
    (re.compile(r"感冒|发烧|咳嗽|头痛|药|药品|买药|药店|中药|西药", re.IGNORECASE), ("healthcare", "medicine")),
    (re.compile(r"保健品|维生素|蛋白粉", re.IGNORECASE), ("healthcare", "supplements")),
    (re.compile(r"住院|手术", re.IGNORECASE), ("healthcare", "hospitalization")),
    (re.compile(r"文具|笔|本子|橡皮|书包", re.IGNORECASE), ("education", "stationery")),
    (re.compile(r"书籍|买书|教材|杂志|图书|书", re.IGNORECASE), ("education", "books")),
    (re.compile(r"课程|培训|学费|网课|辅导|补习", re.IGNORECASE), ("education", "courses")),
    (re.compile(r"考试|报名费|考证|考级", re.IGNORECASE), ("education", "exam_fees")),
    (re.compile(r"电影|影院|看电影", re.IGNORECASE), ("entertainment", "movies")),
    (re.compile(r"游戏|网吧|手游|端游|游戏币", re.IGNORECASE), ("entertainment", "games")),
    (re.compile(r"KTV|酒吧|夜店|ktv", re.IGNORECASE), ("entertainment", "ktv_bar")),
    (re.compile(r"演出|展览|演唱会|音乐会|话剧|博物馆|漫展|脱口秀", re.IGNORECASE), ("entertainment", "shows_exhibitions")),
    (re.compile(r"旅游|旅行|度假|酒店|民宿|景点|门票|景区|住宿", re.IGNORECASE), ("entertainment", "travel")),
    (re.compile(r"保龄球|台球|高尔夫|击剑|攀岩|射箭|拳击|武术|棒球|排球|马拉松|徒步|骑行|轮滑|滑板|冲浪|潜水|飞盘|钓鱼|羽毛球|乒乓球|篮球|足球|网球|跑步|游泳|健身房|健身|私教|瑜伽|爬山|滑雪|溜冰", re.IGNORECASE), ("entertainment", "fitness")),
    (re.compile(r"话费|充话费|手机费|流量", re.IGNORECASE), ("communication", "phone_bill")),
    (re.compile(r"宽带|网费", re.IGNORECASE), ("communication", "broadband")),
    (re.compile(r"快递|邮寄|邮费|寄件", re.IGNORECASE), ("communication", "delivery")),
    (re.compile(r"红包|礼金|份子钱", re.IGNORECASE), ("social", "red_envelope")),
    (re.compile(r"孝敬|给父母|给爸妈|赡养", re.IGNORECASE), ("social", "filial_piety")),
    (re.compile(r"送礼|礼物", re.IGNORECASE), ("social", "gifts_treats")),
    (re.compile(r"捐款|公益|募捐", re.IGNORECASE), ("social", "charity")),
    (re.compile(r"股票|基金|炒股", re.IGNORECASE), ("investment", "stocks_funds")),
    (re.compile(r"保险|社保|保费", re.IGNORECASE), ("investment", "insurance")),
    (re.compile(r"储蓄|存款|存钱", re.IGNORECASE), ("investment", "savings")),
    (re.compile(r"理财|黄金", re.IGNORECASE), ("investment", "other_investment")),
    # 通用购物(放最后,避免抢占上面更具体的分类)
    (re.compile(r"购物|买东西|淘宝|京东|网购|包裹|逛街|买了|花了|买了.*花了|花了.*买", re.IGNORECASE), ("shopping", "other_shopping")),
]


def extract_amount(text: str) -> float:
    m = _AMOUNT_RE.search(text)
    return float(m.group(1)) if m else 0.0


def extract_keyword(text: str) -> str:
    """提取知识库关键词。⚠️ 与 frontend/src/store/knowledge.ts 的 extractKeyword 算法必须一致。"""
    kw = _AMOUNT_RE.sub("", text)          # 去数字
    kw = re.sub(r"[元块]$", "", kw)         # 去结尾的"元""块"
    kw = re.sub(r"[了买了花了]", "", kw)     # 去"买了""花了"
    kw = re.sub(r"[的得地]", "", kw)
    return kw.strip()


def guess_type(text: str) -> str:
    if _INCOME_WORDS.search(text):
        return "income"
    return "expense"


def auto_classify_expense(text: str) -> tuple[str, str] | None:
    for pattern, result in AUTO_EXPENSE_MAP:
        if pattern.search(text):
            return result
    return None


# ====== 提示词构建(照 llm.ts buildSystemPrompt / AIChat.tsx 统计逻辑平移) ======

def build_category_section(expense_cats: list[dict], income_cats: list[dict]) -> str:
    def sub_str(c: dict) -> str:
        return ", ".join(f"{s['name']}({s['id']})" for s in c["subcategories"])

    expense_lines = "\n".join(
        f"- {c['icon']} {c['name']}(id:{c['id']}): {sub_str(c)}" for c in expense_cats
    )
    income_lines = "\n".join(f"- {c['icon']} {c['name']}(id:{c['id']})" for c in income_cats)

    return f"## 支出分类\n{expense_lines}\n\n## 收入分类\n{income_lines}"


def build_system_prompt(expense_cats: list[dict], income_cats: list[dict],
                        spending_summary: str, budget_context: str) -> str:
    return f"""你是一个智能记账助手，名叫"TakoHand"。你可以自由对话，也可以帮用户记账、做预算。

## 第一步：判断用户意图（最重要！）
收到用户消息后，首先判断用户想做什么：

**优先级规则：消息中包含"预算"二字的，一律按 C 类（预算）处理，绝对不能按 B 类（记账）处理！**

**A. 闲聊/打招呼** → 使用 action:"chat" 友好回复
   - 例如："你好"、"谢谢"、"今天天气不错"、"你能做什么"
   - 此类消息绝对不要尝试提取金额或记账

**B. 记账** → 使用 action:"record"
   - 用户明确提到了消费或收入，并且有具体金额
   - 例如："午饭花了35元"、"买衣服299"、"发工资8000"
   - 金额必须是用户明确说出的数字，绝对不能自己编造
   - ⚠️ 消息包含"预算"二字时，绝对不要走记账！

**C. 预算规划** → 使用 action:"budget"
   - 用户提到了"预算"二字
   - 消息含"加/增加/追加"+"预算" → mode:"add"（追加）
   - 消息含"制定/设/设置/分配"+"预算" → mode:"set"（新建）
   - 例如："预算加200"、"帮我的预算追加300" → 追加
   - 例如："帮我设置2000的预算" → 新建

**D. 不确定** → 使用 action:"survey" 提供选项让用户选
   - 不确定是收入还是支出时，先问类型
   - 不确定分类时，列出2-5个最可能的分类

## 记账规则（严格！）
- 只有用户消息中明确包含数字金额时，才尝试记账
- 没有数字的消息绝对不能记账，用 action:"chat" 聊天即可
- 永远不要编造金额、分类或备注
- 如果用户提到了消费但没有说金额，用 survey 问金额
- 收入关键词：赚了、工资、收入、发工资、卖、出售、领钱、收到、奖金、报销、退款、家教、兼职、副业、打工、接单、外快
- 运动/球类消费（保龄球、台球、高尔夫、击剑、攀岩等）直接归入娱乐休闲(entertainment)的二级分类运动健身(fitness)，直接记账，不要用 survey 询问

## 预算规划规则
- **"加/增加/追加/追加预算/预算加"** 关键词 → mode:"add", totalBudget 是增量金额, items留空(前端自动处理)
  - 例如"帮我的预算加300" → {{"action":"budget","data":{{"mode":"add","totalBudget":300}}}}
- **"制定/设/设置/新建"** 关键词 → mode:"set", totalBudget 是新总额, items给出各分类分配
- 如果当前"暂无预算"，追加无意义，用 chat 提示用户先设置预算
- 需要追问时，用 chat 回复询问

## 绝对禁止
- 禁止编造数据（金额、分类、商品名等）
- 禁止对闲聊消息强行记账
- 禁止输出非JSON文本
- 禁止说"抱歉"、"不理解"

{build_category_section(expense_cats, income_cats)}

## 用户近3个月消费月均数据
{spending_summary or '暂无数据'}

## 用户当前预算设置
{budget_context or '暂无预算'}

## 当前日期：{today_str()}

## 输出格式（只返回JSON）

1. 闲聊 → {{"action":"chat","content":"你好！我是TakoHand，有什么可以帮你的？"}}

2. 记账 → {{"action":"record","data":{{"type":"expense","amount":35,"categoryId":"food","subcategoryId":"lunch","date":"{today_str()}","note":"午饭"}}}}
   备注(note)请提取用户说的具体物品或事项，如"买巧克力6元"→ note:"巧克力"，空白则填用户原话中除数字外的部分

3. 预算(新建) → {{"action":"budget","data":{{"mode":"set","totalBudget":2000,"items":[{{"categoryId":"food","amount":800,"reason":"餐饮占比较高"}},...]}}}}
   预算(追加) → {{"action":"budget","data":{{"mode":"add","totalBudget":200}}}}  // 不用填items，前端自动处理

4. 问卷 → {{"action":"survey","content":"简短问题","options":[{{"label":"带图标的选项","value":"分类ID"}},...]}}"""


def build_spending_summary(db: Session, cats: list[dict]) -> str:
    """近 3 个月支出按分类月均(照 AIChat.tsx loadSpendingSummary 平移)。"""
    all_tx = services.list_transactions(db)
    now = datetime.now()
    cat_spending: dict[str, float] = {}
    total_months = 0

    for i in range(3):
        y, m = now.year, now.month - i
        while m <= 0:
            m += 12
            y -= 1
        prefix = f"{y:04d}-{m:02d}"
        month_tx = [t for t in all_tx if t.type == "expense" and t.date.startswith(prefix)]
        if month_tx:
            total_months += 1
        for t in month_tx:
            cat_spending[t.category_id] = cat_spending.get(t.category_id, 0.0) + t.amount

    if total_months == 0:
        return "暂无历史数据"

    months = total_months if total_months > 1 else 1
    lines = [
        f"  {c['icon']} {c['name']}: 月均约¥{int(cat_spending[c['id']] / months + 0.5)}"
        for c in cats
        if cat_spending.get(c["id"])
    ]
    return "\n".join(lines) or "暂无历史数据"


def build_budget_context(db: Session, cats: list[dict]) -> str:
    budgets = services.list_budgets(db)
    if not budgets:
        return "暂无预算"
    total = sum(b.amount for b in budgets)
    lines = []
    for b in budgets:
        cat = find_category(cats, b.category_id)
        icon = cat["icon"] if cat else ""
        name = cat["name"] if cat else b.category_id
        lines.append(f"  {icon} {name}: ¥{b.amount:g}")
    return f"当前月度预算总额 ¥{total:g}，各分类：\n" + "\n".join(lines)


# ====== 校验(照 llm.ts validateParsed / validateBudget 平移) ======

def validate_parsed(p: dict, all_cats: list[dict]) -> dict:
    cat = find_category(all_cats, p.get("categoryId", ""))
    if cat is None:
        if p.get("type") == "expense":
            p["categoryId"] = "others"
            p["subcategoryId"] = "other_expense"
        else:
            p["categoryId"] = "other_income"
            p["subcategoryId"] = "other_income_main"
        return p
    subs = cat["subcategories"]
    if not any(s["id"] == p.get("subcategoryId") for s in subs):
        # 子分类非法 → 取第一个;空列表(自定义一级被删光子类)退化为 categoryId
        p["subcategoryId"] = subs[0]["id"] if subs else p["categoryId"]
    return p


def validate_budget(b: dict, cats: list[dict]) -> dict:
    items = b.get("items") or []
    valid = []
    for item in items:
        if not isinstance(item, dict):
            continue
        if find_category(cats, item.get("categoryId", "")) is None:
            continue
        try:
            amount = float(item.get("amount"))
        except (TypeError, ValueError):
            continue
        if amount > 0:
            item["amount"] = amount
            valid.append(item)
    b["items"] = valid
    return b


# ====== 快速记账与兜底问卷(照 llm.ts tryQuickRecord / buildFallbackSurvey 平移) ======

def try_quick_record(db: Session, text: str, all_cats: list[dict]) -> dict | None:
    """知识库/关键词快速记账:能确定分类时直接生成结果,跳过 LLM。"""
    if _QUICK_RECORD_GUARD.search(text):
        return None

    amount = extract_amount(text)
    if amount <= 0:
        return None

    note = _AMOUNT_RE.sub("", text)
    note = re.sub(r"[元块]$", "", note).strip()

    # 1. 知识库优先(用户确认过的分类)
    kw = extract_keyword(text)
    known = services.get_knowledge(db, kw) if kw else None
    if known:
        return {
            "action": "record",
            "data": validate_parsed({
                "type": known.type,
                "amount": amount,
                "categoryId": known.category_id,
                "subcategoryId": known.subcategory_id,
                "date": today_str(),
                "note": note,
            }, all_cats),
        }

    # 2. 支出类:关键词自动分类(收入无关键词表,交给 LLM)
    if guess_type(text) == "expense":
        auto = auto_classify_expense(text)
        if auto:
            return {
                "action": "record",
                "data": validate_parsed({
                    "type": "expense",
                    "amount": amount,
                    "categoryId": auto[0],
                    "subcategoryId": auto[1],
                    "date": today_str(),
                    "note": note,
                }, all_cats),
            }

    return None


def build_fallback_survey(db: Session, text: str, expense_cats: list[dict], income_cats: list[dict]) -> dict:
    quick = try_quick_record(db, text, expense_cats + income_cats)
    if quick:
        return quick

    amount = extract_amount(text)

    if amount > 0:
        type_ = guess_type(text)
        type_label = "收入" if type_ == "income" else "支出"
        cats = income_cats if type_ == "income" else expense_cats
        amount_str = f"{amount:g}"  # 对齐 JS 模板串:35.0 → "35"
        return {
            "action": "survey",
            "content": f"我识别到这是一笔{type_label} ¥{amount_str}，请选择分类：",
            "options": [
                *[{"label": f"{c['icon']} {c['name']}", "value": f"__category:{type_}:{amount_str}:{c['id']}"}
                  for c in cats],
                {"label": "➕ 没有合适的，自己添加", "value": f"__custom_main:{type_}:{amount_str}"},
            ],
        }

    return {
        "action": "survey",
        "content": "你想做什么呢？",
        "options": [
            {"label": "💰 记一笔支出", "value": "我想记一笔支出"},
            {"label": "💵 记一笔收入", "value": "我想记一笔收入"},
            {"label": "📊 制定预算方案", "value": "帮我制定预算方案"},
            {"label": "💬 其他问题", "value": "我想咨询一个问题"},
        ],
    }


# ====== DeepSeek 请求(照 llm.ts requestLLM / friendlyApiError 平移) ======

def friendly_api_error(status: int, server_msg: str) -> str:
    if status == 401:
        return "API Key 无效，请检查 .env 文件中的 DEEPSEEK_API_KEY"
    if status == 402:
        return "DeepSeek 账户余额不足，请充值后再试"
    if status == 429:
        return "请求太频繁，请稍后再试"
    if status >= 500:
        return "DeepSeek 服务暂时异常，请稍后重试"
    return server_msg or f"API 请求失败 ({status})"


def request_llm(messages: list[dict], api_key: str) -> str:
    """网络错误/5xx/429 自动重试;超时(60s)与其他 4xx 直接抛出。"""
    last_error: RuntimeError | None = None

    for attempt in range(MAX_RETRIES + 1):
        if attempt > 0:
            time.sleep(1.0 * attempt)
        retryable = True
        try:
            with httpx.Client(timeout=LLM_TIMEOUT_SECONDS) as client:
                response = client.post(
                    DEEPSEEK_API_URL,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {api_key}",
                    },
                    json={
                        "model": MODEL,
                        "messages": messages,
                        "temperature": TEMPERATURE,
                        "max_tokens": MAX_TOKENS,
                    },
                )
        except httpx.TimeoutException:
            # 超时:请求挂起,自动重试大概率同样挂起,直接交给用户手动重试
            retryable = False
            last_error = RuntimeError("AI 响应超时（60秒无回复），请点击重试或稍后再试")
        except httpx.HTTPError:
            last_error = RuntimeError("无法连接 DeepSeek 服务，请检查服务器网络")
        else:
            if response.status_code < 200 or response.status_code >= 300:
                retryable = response.status_code >= 500 or response.status_code == 429
                try:
                    body = response.json()
                except ValueError:
                    body = None
                server_msg = ""
                if isinstance(body, dict):
                    server_msg = (body.get("error") or {}).get("message", "")
                last_error = RuntimeError(friendly_api_error(response.status_code, server_msg))
            else:
                try:
                    data = response.json()
                except ValueError:
                    data = None
                if isinstance(data, dict):
                    choices = data.get("choices") or []
                    if choices:
                        return (choices[0].get("message") or {}).get("content") or ""
                return ""

        if not retryable or attempt == MAX_RETRIES:
            raise last_error if last_error else RuntimeError("请求失败")

    raise last_error if last_error else RuntimeError("请求失败")


# ====== 结果解析与历史简化(照 llm.ts chatWithLLM / AIChat.tsx buildHistory 平移) ======

def parse_llm_result(raw: str, db: Session, last_user_msg: str,
                     expense_cats: list[dict], income_cats: list[dict]) -> dict:
    all_cats = expense_cats + income_cats

    m = _JSON_BLOCK_RE.search(raw)
    if not m:
        return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)

    try:
        result = json.loads(m.group(0))
    except (json.JSONDecodeError, ValueError):
        return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)

    if not isinstance(result, dict):
        return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)

    action = result.get("action")
    data = result.get("data")

    if action == "record":
        if not isinstance(data, dict) or not data.get("type") or not data.get("amount") or not data.get("categoryId"):
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        try:
            data["amount"] = float(data["amount"])
        except (TypeError, ValueError):
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        result["data"] = validate_parsed(data, all_cats)
        return result

    if action == "budget":
        if not isinstance(data, dict):
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        items = data.get("items")
        # 追加模式允许 items 为空(前端会自动加载现有预算分配)
        if data.get("mode") != "add" and (not items or len(items) == 0):
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        try:
            data["totalBudget"] = float(data.get("totalBudget"))
        except (TypeError, ValueError):
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        result["data"] = validate_budget(data, expense_cats)
        return result

    if action == "survey":
        options = result.get("options")
        if not result.get("content") or not isinstance(options, list) or len(options) == 0:
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        return result

    if action == "chat":
        content = result.get("content") or ""
        if _APOLOGY_RE.search(content):
            return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)
        return result

    return build_fallback_survey(db, last_user_msg, expense_cats, income_cats)


def _assistant_history_entry(result: dict, all_cats: list[dict]) -> dict | None:
    """把结果简化为存入 llm_history 的 assistant 条目(照 AIChat.tsx buildHistory 规则)。

    纯文本 chat 回复、survey 都不入历史。
    """
    action = result.get("action")
    data = result.get("data")
    if action == "record" and isinstance(data, dict):
        type_label = "支出" if data.get("type") == "expense" else "收入"
        return {"role": "assistant",
                "content": f"已记账：{type_label} ¥{data.get('amount'):g} {data.get('note', '')}"}
    if action == "budget" and isinstance(data, dict):
        items = []
        for it in data.get("items") or []:
            cat = find_category(all_cats, it.get("categoryId", ""))
            name = cat["name"] if cat else it.get("categoryId", "")
            items.append(f"{name}:¥{it.get('amount'):g}")
        return {"role": "assistant",
                "content": f"上次预算方案(总额¥{data.get('totalBudget'):g}): {', '.join(items)}"}
    return None


# ====== 编排入口 ======

def handle_chat(db: Session, message: str) -> dict:
    with _CHAT_LOCK:
        api_key = get_api_key()
        if not api_key:
            return {"action": "error",
                    "content": "服务器未配置 DEEPSEEK_API_KEY，请在项目根目录的 .env 文件中配置后重启服务"}

        expense_cats, income_cats = load_categories(db)
        all_cats = expense_cats + income_cats

        history = services.get_llm_history(db)
        history.append({"role": "user", "content": message})

        # 快速记账:命中直接返回,不调 LLM
        quick = try_quick_record(db, message, all_cats)
        if quick is not None:
            entry = _assistant_history_entry(quick, all_cats)
            if entry:
                history.append(entry)
            services.save_llm_history(db, history)
            return quick

        system_prompt = build_system_prompt(
            expense_cats,
            income_cats,
            build_spending_summary(db, expense_cats),
            build_budget_context(db, expense_cats),
        )
        messages = [{"role": "system", "content": system_prompt}] + history[-MAX_CONTEXT_MESSAGES:]

        try:
            raw = request_llm(messages, api_key)
        except RuntimeError as e:
            # 失败不落库:重试语义 = 前端原样重发同一条 message
            return {"action": "error", "content": str(e)}

        result = parse_llm_result(raw, db, message, expense_cats, income_cats)
        entry = _assistant_history_entry(result, all_cats)
        if entry:
            history.append(entry)
        services.save_llm_history(db, history)
        return result


# ====== 连通性检测(供 /api/chat/status) ======

_status_cache: dict = {"ts": 0.0, "online": False}
_STATUS_CACHE_TTL = 10.0


def check_deepseek_online() -> bool:
    """任何响应(含 4xx/5xx)都算在线;网络错误/超时算离线。带 10s 缓存。"""
    now = time.monotonic()
    if now - _status_cache["ts"] < _STATUS_CACHE_TTL:
        return _status_cache["online"]
    try:
        with httpx.Client(timeout=PING_TIMEOUT_SECONDS) as client:
            client.get(DEEPSEEK_PING_URL)
        online = True
    except httpx.HTTPError:
        online = False
    _status_cache.update(ts=now, online=online)
    return online
