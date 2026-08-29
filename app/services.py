"""业务逻辑层：所有数据库操作集中在这里，路由层只负责接收请求和返回结果"""
from datetime import datetime
from uuid import uuid4

from sqlalchemy.orm import Session

from . import models

DEFAULT_SETTINGS = {
    "theme": "cream",
    "profile": {"nickname": "", "avatarEmoji": "🐼"},
}


# ====== 交易记录 ======

def list_transactions(db: Session) -> list[models.Transaction]:
    return db.query(models.Transaction).order_by(models.Transaction.created_at.desc()).all()


def create_transaction(db: Session, data: dict) -> models.Transaction:
    t = models.Transaction(
        id=data.get("id") or uuid4().hex,
        type=data["type"],
        amount=data["amount"],
        category_id=data["category_id"],
        subcategory_id=data["subcategory_id"],
        date=data["date"],
        note=data.get("note", ""),
        created_at=data.get("created_at") or datetime.now().isoformat(),
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


def update_transaction(db: Session, tid: str, data: dict) -> models.Transaction | None:
    t = db.get(models.Transaction, tid)
    if t is None:
        return None
    t.type = data["type"]
    t.amount = data["amount"]
    t.category_id = data["category_id"]
    t.subcategory_id = data["subcategory_id"]
    t.date = data["date"]
    t.note = data.get("note", "")
    db.commit()
    db.refresh(t)
    return t


def delete_transaction(db: Session, tid: str) -> None:
    t = db.get(models.Transaction, tid)
    if t is not None:
        db.delete(t)
        db.commit()


# ====== 分类预算 ======

def list_budgets(db: Session) -> list[models.CategoryBudget]:
    return db.query(models.CategoryBudget).all()


def replace_budgets(db: Session, items: list[dict]) -> list[models.CategoryBudget]:
    """整体替换预算配置（前端一次性提交全部分类预算）"""
    db.query(models.CategoryBudget).delete()
    rows = [models.CategoryBudget(category_id=it["category_id"], amount=it["amount"]) for it in items]
    db.add_all(rows)
    db.commit()
    return rows


# ====== 应用设置 ======

def get_settings(db: Session) -> dict:
    row = db.get(models.AppSetting, 1)
    data = dict(row.data) if row else dict(DEFAULT_SETTINGS)
    # AI Key 由后端环境变量持有,绝不返回给前端(老库里可能存有明文 key)
    data.pop("deepseekApiKey", None)
    return data


def save_settings(db: Session, data: dict) -> dict:
    # 前端整体覆盖时可能带旧字段,统一丢弃,防止把明文 key 写回数据库
    data.pop("deepseekApiKey", None)
    row = db.get(models.AppSetting, 1)
    if row is None:
        row = models.AppSetting(id=1, data=data)
        db.add(row)
    else:
        row.data = data
    db.commit()
    return dict(row.data)


# ====== 知识库 ======

def get_knowledge(db: Session, keyword: str) -> models.KnowledgeEntry | None:
    return db.get(models.KnowledgeEntry, keyword)


def save_knowledge(db: Session, keyword: str, data: dict) -> models.KnowledgeEntry:
    row = db.get(models.KnowledgeEntry, keyword)
    if row is None:
        row = models.KnowledgeEntry(keyword=keyword, **data)
        db.add(row)
    else:
        row.category_id = data["category_id"]
        row.subcategory_id = data["subcategory_id"]
        row.type = data["type"]
    db.commit()
    db.refresh(row)
    return row


# ====== AI 对话历史 ======

def get_chat_history(db: Session) -> list:
    row = db.get(models.ChatHistory, 1)
    return list(row.messages) if row else []


def save_chat_history(db: Session, messages: list) -> list:
    trimmed = messages[-50:]  # 只保留最近 50 条
    row = db.get(models.ChatHistory, 1)
    if row is None:
        row = models.ChatHistory(id=1, messages=trimmed)
        db.add(row)
    else:
        row.messages = trimmed
    db.commit()
    return trimmed


def clear_chat_history(db: Session) -> None:
    row = db.get(models.ChatHistory, 1)
    if row is not None:
        db.delete(row)
        db.commit()


# ====== LLM 对话上下文(后端独占,只存 role/content 精简对) ======

def get_llm_history(db: Session) -> list:
    row = db.get(models.LLMHistory, 1)
    return list(row.messages) if row else []


def save_llm_history(db: Session, messages: list) -> list:
    trimmed = messages[-50:]  # 只保留最近 50 条
    row = db.get(models.LLMHistory, 1)
    if row is None:
        row = models.LLMHistory(id=1, messages=trimmed)
        db.add(row)
    else:
        row.messages = trimmed
    db.commit()
    return trimmed


def clear_llm_history(db: Session) -> None:
    row = db.get(models.LLMHistory, 1)
    if row is not None:
        db.delete(row)
        db.commit()


# ====== 自定义分类 ======

def list_custom_categories(db: Session) -> list[models.CustomCategory]:
    return db.query(models.CustomCategory).order_by(models.CustomCategory.created_at.asc()).all()


def create_custom_category(db: Session, data: dict) -> models.CustomCategory:
    row = models.CustomCategory(
        id=uuid4().hex,
        type=data["type"],
        name=data["name"],
        icon=data.get("icon") or "🏷️",
        parent_id=data.get("parent_id"),
        created_at=datetime.now().isoformat(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def delete_custom_category(db: Session, cid: str) -> models.CustomCategory | None:
    row = db.get(models.CustomCategory, cid)
    if row is None:
        return None
    if row.parent_id is None:
        # 删除一级分类时，连同它的二级分类一起删除
        db.query(models.CustomCategory).filter(models.CustomCategory.parent_id == cid).delete()
    db.delete(row)
    db.commit()
    return row
