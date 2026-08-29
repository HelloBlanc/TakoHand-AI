from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/api/custom-categories", tags=["custom-categories"])


@router.get("", response_model=list[schemas.CustomCategoryOut])
def list_custom_categories(db: Session = Depends(get_db)):
    return services.list_custom_categories(db)


@router.post("", response_model=schemas.CustomCategoryOut)
def create_custom_category(data: schemas.CustomCategoryIn, db: Session = Depends(get_db)):
    return services.create_custom_category(db, data.model_dump())


@router.delete("/{cid}")
def delete_custom_category(cid: str, db: Session = Depends(get_db)):
    row = services.delete_custom_category(db, cid)
    if row is None:
        raise HTTPException(status_code=404, detail="分类不存在")
    return {"ok": True}
