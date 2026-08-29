from pydantic import BaseModel, ConfigDict, Field


class TransactionIn(BaseModel):
    """新增/修改交易记录的请求体"""

    id: str | None = None
    type: str
    amount: float
    category_id: str
    subcategory_id: str
    date: str
    note: str = ""
    created_at: str | None = None


class TransactionOut(BaseModel):
    """交易记录响应体"""

    model_config = ConfigDict(from_attributes=True)

    id: str
    type: str
    amount: float
    category_id: str
    subcategory_id: str
    date: str
    note: str
    created_at: str


class CategoryBudgetIn(BaseModel):
    category_id: str
    amount: float


class CategoryBudgetOut(CategoryBudgetIn):
    model_config = ConfigDict(from_attributes=True)


class KnowledgeIn(BaseModel):
    category_id: str
    subcategory_id: str
    type: str


class KnowledgeOut(KnowledgeIn):
    model_config = ConfigDict(from_attributes=True)

    keyword: str


class ChatHistoryIn(BaseModel):
    messages: list


class ChatIn(BaseModel):
    """AI 对话请求体"""

    message: str = Field(min_length=1)


class ExportRow(BaseModel):
    """Excel 导出的单行数据"""

    date: str
    type: str
    category: str
    subcategory: str
    amount: float
    note: str = ""


class CustomCategoryIn(BaseModel):
    """新增自定义分类的请求体"""

    type: str
    name: str
    icon: str = "🏷️"
    parent_id: str | None = None


class CustomCategoryOut(CustomCategoryIn):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: str
