from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/api/chat-history", tags=["chat"])


@router.get("")
def get_chat_history(db: Session = Depends(get_db)) -> list:
    return services.get_chat_history(db)


@router.put("")
def save_chat_history(data: schemas.ChatHistoryIn, db: Session = Depends(get_db)):
    return services.save_chat_history(db, data.messages)


@router.delete("")
def clear_chat_history(db: Session = Depends(get_db)):
    services.clear_chat_history(db)
    services.clear_llm_history(db)
    return {"ok": True}
