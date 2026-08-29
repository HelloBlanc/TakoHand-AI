from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import schemas, services

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


@router.get("/{keyword}", response_model=schemas.KnowledgeOut)
def get_knowledge(keyword: str, db: Session = Depends(get_db)):
    row = services.get_knowledge(db, keyword)
    if row is None:
        raise HTTPException(status_code=404, detail="知识库中没有该关键词")
    return row


@router.put("/{keyword}", response_model=schemas.KnowledgeOut)
def save_knowledge(keyword: str, data: schemas.KnowledgeIn, db: Session = Depends(get_db)):
    return services.save_knowledge(db, keyword, data.model_dump())
