from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/api/budgets", tags=["budgets"])


@router.get("", response_model=list[schemas.CategoryBudgetOut])
def list_budgets(db: Session = Depends(get_db)):
    return services.list_budgets(db)


@router.put("", response_model=list[schemas.CategoryBudgetOut])
def replace_budgets(items: list[schemas.CategoryBudgetIn], db: Session = Depends(get_db)):
    return services.replace_budgets(db, [it.model_dump() for it in items])
