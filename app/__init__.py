from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from .database import Base, engine
from .routers import ai, budgets, chat, custom_categories, export, knowledge, settings, transactions

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


def create_app() -> FastAPI:
    """创建 FastAPI 应用：注册所有路由，并托管前端静态页面"""
    Base.metadata.create_all(bind=engine)

    app = FastAPI(title="TakoHand", description="本地记账应用后端 API", version="1.0.0")

    app.include_router(transactions.router)
    app.include_router(ai.router)
    app.include_router(budgets.router)
    app.include_router(settings.router)
    app.include_router(knowledge.router)
    app.include_router(chat.router)
    app.include_router(custom_categories.router)
    app.include_router(export.router)

    assets = FRONTEND_DIST / "assets"
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        """前端是单页应用，任何非 API 路径都返回 index.html"""
        index = FRONTEND_DIST / "index.html"
        if not index.is_file():
            return HTMLResponse(
                "<h3>前端尚未构建，请先在 frontend 目录执行 npm install && npm run build</h3>",
                status_code=503,
            )
        if full_path:
            root = FRONTEND_DIST.resolve()
            candidate = (FRONTEND_DIST / full_path).resolve()
            if candidate.is_file() and candidate.is_relative_to(root):
                return FileResponse(candidate)
        return FileResponse(index)

    return app
