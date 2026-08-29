"""内置分类常量(供 AI 提示词/校验使用)。

⚠️ 与 frontend/src/data/categories.ts 必须保持同步!
修改内置分类(id/name/icon/subcategories)时两端都要改。
(TODO: 未来可改为后端提供 /api/categories 单源,前端拉取,消除双维护。)
"""
import copy

from sqlalchemy.orm import Session

from . import services

# 结构与 categories.ts 完全一致:
# {"id", "name", "icon", "subcategories": [{"id", "name"}, ...]}
EXPENSE_CATEGORIES: list[dict] = [
    {"id": "food", "name": "餐饮饮食", "icon": "🍽️", "subcategories": [
        {"id": "breakfast", "name": "早餐"}, {"id": "lunch", "name": "午餐"},
        {"id": "dinner", "name": "晚餐"}, {"id": "vegetables", "name": "蔬菜"},
        {"id": "fruits", "name": "水果"}, {"id": "snacks", "name": "零食"},
        {"id": "groceries", "name": "食材调料"}, {"id": "takeout", "name": "外卖"},
        {"id": "dining_out", "name": "聚餐请客"},
    ]},
    {"id": "transport", "name": "交通出行", "icon": "🚗", "subcategories": [
        {"id": "public_transit", "name": "公交地铁"}, {"id": "ride_hailing", "name": "出租车/网约车"},
        {"id": "fuel_charging", "name": "加油充电"}, {"id": "parking", "name": "停车费"},
        {"id": "train", "name": "火车票"}, {"id": "flight", "name": "机票"},
        {"id": "car_maintenance", "name": "汽车保养"},
    ]},
    {"id": "shopping", "name": "购物消费", "icon": "🛒", "subcategories": [
        {"id": "daily_necessities", "name": "日用品"}, {"id": "electronics", "name": "数码产品"},
        {"id": "appliances", "name": "家电"}, {"id": "home_goods", "name": "家居用品"},
        {"id": "pet_supplies", "name": "宠物用品"}, {"id": "other_shopping", "name": "其他购物"},
    ]},
    {"id": "housing", "name": "住房居住", "icon": "🏠", "subcategories": [
        {"id": "rent_mortgage", "name": "房租/房贷"}, {"id": "utilities", "name": "水电燃气"},
        {"id": "property_fee", "name": "物业费"}, {"id": "repair_renovation", "name": "维修装修"},
        {"id": "home_furnishing", "name": "家居家装"},
    ]},
    {"id": "healthcare", "name": "医疗健康", "icon": "💊", "subcategories": [
        {"id": "clinic", "name": "门诊挂号"}, {"id": "medicine", "name": "药品"},
        {"id": "hospitalization", "name": "住院"}, {"id": "checkup", "name": "体检"},
        {"id": "dental_eye", "name": "牙科眼科"}, {"id": "supplements", "name": "保健品"},
    ]},
    {"id": "education", "name": "教育学习", "icon": "📚", "subcategories": [
        {"id": "books", "name": "书籍"}, {"id": "courses", "name": "课程培训"},
        {"id": "exam_fees", "name": "考试报名"}, {"id": "stationery", "name": "文具用品"},
        {"id": "learning_software", "name": "学习软件"},
    ]},
    {"id": "entertainment", "name": "娱乐休闲", "icon": "🎮", "subcategories": [
        {"id": "movies", "name": "电影"}, {"id": "games", "name": "游戏"},
        {"id": "travel", "name": "旅游度假"}, {"id": "fitness", "name": "运动健身"},
        {"id": "ktv_bar", "name": "KTV/酒吧"}, {"id": "shows_exhibitions", "name": "演出展览"},
    ]},
    {"id": "communication", "name": "通讯网络", "icon": "📡", "subcategories": [
        {"id": "phone_bill", "name": "手机话费"}, {"id": "broadband", "name": "宽带费用"},
        {"id": "delivery", "name": "快递物流"},
    ]},
    {"id": "clothing_beauty", "name": "服饰美妆", "icon": "👗", "subcategories": [
        {"id": "clothing_shoes", "name": "衣物鞋帽"}, {"id": "skincare_makeup", "name": "护肤化妆"},
        {"id": "accessories", "name": "首饰配饰"}, {"id": "hair_beauty", "name": "美容美发"},
    ]},
    {"id": "social", "name": "人情往来", "icon": "🎁", "subcategories": [
        {"id": "red_envelope", "name": "红包礼金"}, {"id": "filial_piety", "name": "孝敬父母"},
        {"id": "gifts_treats", "name": "请客送礼"}, {"id": "charity", "name": "捐款公益"},
    ]},
    {"id": "investment", "name": "投资理财", "icon": "💰", "subcategories": [
        {"id": "stocks_funds", "name": "股票基金"}, {"id": "insurance", "name": "保险"},
        {"id": "savings", "name": "储蓄"}, {"id": "other_investment", "name": "其他投资"},
    ]},
    {"id": "others", "name": "其他支出", "icon": "📦", "subcategories": [
        {"id": "other_expense", "name": "其他（无法归类）"},
    ]},
]

INCOME_CATEGORIES: list[dict] = [
    {"id": "salary", "name": "工资", "icon": "💼", "subcategories": [
        {"id": "salary_main", "name": "基本工资"},
    ]},
    {"id": "bonus", "name": "奖金", "icon": "🧧", "subcategories": [
        {"id": "bonus_main", "name": "奖金收入"},
    ]},
    {"id": "freelance", "name": "兼职/自由职业", "icon": "💻", "subcategories": [
        {"id": "freelance_main", "name": "兼职收入"},
    ]},
    {"id": "investment_income", "name": "投资收益", "icon": "📈", "subcategories": [
        {"id": "investment_income_main", "name": "投资收益"},
    ]},
    {"id": "rental", "name": "租金收入", "icon": "🏘️", "subcategories": [
        {"id": "rental_main", "name": "租金收入"},
    ]},
    {"id": "refund", "name": "退款/报销", "icon": "↩️", "subcategories": [
        {"id": "refund_main", "name": "退款/报销"},
    ]},
    {"id": "gift_received", "name": "红包/礼金收入", "icon": "🎁", "subcategories": [
        {"id": "gift_received_main", "name": "红包/礼金"},
    ]},
    {"id": "other_income", "name": "其他收入", "icon": "📦", "subcategories": [
        {"id": "other_income_main", "name": "其他收入"},
    ]},
]


def load_categories(db: Session) -> tuple[list[dict], list[dict]]:
    """内置 + 自定义分类深拷贝合并,顺序同前端 applyCustomCategories。

    每次调用返回全新对象,调用方可以放心修改。
    """
    expense = copy.deepcopy(EXPENSE_CATEGORIES)
    income = copy.deepcopy(INCOME_CATEGORIES)
    customs = services.list_custom_categories(db)

    def find_in_all(cid: str) -> dict | None:
        return find_category(expense, cid) or find_category(income, cid)

    # 先加一级分类
    for c in customs:
        if c.parent_id:
            continue
        target = income if c.type == "income" else expense
        target.append({"id": c.id, "name": c.name, "icon": c.icon or "🏷️", "subcategories": []})
    # 再挂二级分类(可挂在内置一级下)
    for c in customs:
        if not c.parent_id:
            continue
        parent = find_in_all(c.parent_id)
        if parent:
            parent["subcategories"].append({"id": c.id, "name": c.name})

    return expense, income


def find_category(cats: list[dict], cid: str) -> dict | None:
    for c in cats:
        if c["id"] == cid:
            return c
    return None
