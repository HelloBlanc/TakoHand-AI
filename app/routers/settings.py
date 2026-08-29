from typing import Any

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from .. import services

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
def get_settings(db: Session = Depends(get_db)) -> dict[str, Any]:
    return services.get_settings(db)


@router.put("")
def save_settings(data: dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return services.save_settings(db, data)
