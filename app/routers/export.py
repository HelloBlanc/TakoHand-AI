from datetime import date
from io import BytesIO
from urllib.parse import quote

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from openpyxl import Workbook

from ..schemas import ExportRow

router = APIRouter(prefix="/api", tags=["export"])


@router.post("/export")
def export_excel(rows: list[ExportRow]):
    """把前端传来的账单行数据生成 Excel 文件并下载"""
    wb = Workbook()
    ws = wb.active
    ws.title = "账单"
    ws.append(["日期", "类型", "一级分类", "二级分类", "金额", "备注"])
    for r in rows:
        ws.append([r.date, r.type, r.category, r.subcategory, r.amount, r.note])

    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)

    filename = f"TakoHand_{date.today().strftime('%Y-%m-%d')}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"},
    )
