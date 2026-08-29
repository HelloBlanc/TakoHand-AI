from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from .. import ai, schemas

router = APIRouter(prefix="/api/chat", tags=["ai"])


@router.post("")
def chat(data: schemas.ChatIn, db: Session = Depends(get_db)) -> dict:
    return ai.handle_chat(db, data.message)


@router.get("/status")
def chat_status() -> dict:
    key = ai.get_api_key()
    if not key:
        return {"key_configured": False, "api_online": None}
    return {"key_configured": True, "api_online": ai.check_deepseek_online()}
