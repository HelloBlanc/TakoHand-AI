from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


@router.get("", response_model=list[schemas.TransactionOut])
def list_transactions(db: Session = Depends(get_db)):
    return services.list_transactions(db)


@router.post("", response_model=schemas.TransactionOut)
def create_transaction(data: schemas.TransactionIn, db: Session = Depends(get_db)):
    return services.create_transaction(db, data.model_dump())


@router.put("/{tid}", response_model=schemas.TransactionOut)
def update_transaction(tid: str, data: schemas.TransactionIn, db: Session = Depends(get_db)):
    t = services.update_transaction(db, tid, data.model_dump())
    if t is None:
        raise HTTPException(status_code=404, detail="记录不存在")
    return t


@router.delete("/{tid}")
def delete_transaction(tid: str, db: Session = Depends(get_db)):
    services.delete_transaction(db, tid)
    return {"ok": True}
