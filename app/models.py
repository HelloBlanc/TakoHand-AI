from sqlalchemy import JSON, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Transaction(Base):
    """交易记录：支出/收入"""

    __tablename__ = "transactions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    type: Mapped[str] = mapped_column(String(16))  # expense / income
    amount: Mapped[float]
    category_id: Mapped[str] = mapped_column(String(64))
    subcategory_id: Mapped[str] = mapped_column(String(64))
    date: Mapped[str] = mapped_column(String(10))  # YYYY-MM-DD
    note: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[str] = mapped_column(String(32))


class CategoryBudget(Base):
    """分类月度预算"""

    __tablename__ = "category_budgets"

    category_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    amount: Mapped[float]


class AppSetting(Base):
    """应用设置（单行 JSON）"""

    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data: Mapped[dict] = mapped_column(JSON)


class KnowledgeEntry(Base):
    """AI 分类知识库：物品关键词 → 分类"""

    __tablename__ = "knowledge"

    keyword: Mapped[str] = mapped_column(String(128), primary_key=True)
    category_id: Mapped[str] = mapped_column(String(64))
    subcategory_id: Mapped[str] = mapped_column(String(64))
    type: Mapped[str] = mapped_column(String(16))


class ChatHistory(Base):
    """AI 对话历史（单行 JSON，保留最近 50 条）"""

    __tablename__ = "chat_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    messages: Mapped[list] = mapped_column(JSON)


class LLMHistory(Base):
    """发给 DeepSeek 的对话上下文(单行 JSON,只存 role/content 精简对,保留最近 50 条)"""

    __tablename__ = "llm_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    messages: Mapped[list] = mapped_column(JSON)


class CustomCategory(Base):
    """用户自定义分类（一级/二级，parent_id 为空表示一级分类）"""

    __tablename__ = "custom_categories"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    type: Mapped[str] = mapped_column(String(16))  # expense / income
    name: Mapped[str] = mapped_column(String(64))
    icon: Mapped[str] = mapped_column(String(16), default="🏷️")
    parent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[str] = mapped_column(String(32))
