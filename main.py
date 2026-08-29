import os
import threading
import webbrowser

from dotenv import load_dotenv
import uvicorn

# 加载项目根目录的 .env 文件(配置 DEEPSEEK_API_KEY 等)
load_dotenv()

from app import create_app

app = create_app()

if __name__ == "__main__":
    host = os.environ.get("HABAI_HOST", "127.0.0.1")
    port = int(os.environ.get("HABAI_PORT", "8000"))
    # 服务器等无浏览器环境跳过自动打开
    if os.environ.get("HABAI_NO_BROWSER") != "1":
        threading.Timer(1.5, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    uvicorn.run(app, host=host, port=port)
