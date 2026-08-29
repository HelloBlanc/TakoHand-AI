# TakoHand（Python 版）

TakoHand 的 Python 网页版实现：**FastAPI 后端 + React 前端 + SQLite 数据库**，功能与桌面版完全一致。

## 技术栈

| 层 | 技术 |
|----|------|
| 后端框架 | Python + FastAPI（RESTful API，自动生成 Swagger 接口文档） |
| 数据库 | SQLite + SQLAlchemy ORM（数据存在本地 `data/habaijizhang.db` 文件） |
| 前端 | React + TypeScript + Vite + Ant Design（构建后由 FastAPI 直接托管） |
| Excel 导出 | openpyxl（后端生成 .xlsx 文件） |
| AI 记账 | DeepSeek API（后端代理调用，Key 配置在项目根目录 .env 文件，浏览器不接触） |

## 项目结构（路由 / 业务 / 模型分层）

```
HabaijizhangPython/
├── main.py                  # 入口：启动服务并自动打开浏览器
├── start.bat                # 双击启动
├── requirements.txt         # Python 依赖
├── app/
│   ├── database.py          # 数据库连接（SQLAlchemy）
│   ├── models.py            # ORM 模型：交易、预算、设置、知识库、聊天记录、LLM 上下文
│   ├── schemas.py           # Pydantic 数据模型（请求/响应校验）
│   ├── services.py          # 业务逻辑层（所有数据操作集中在这里）
│   ├── categories.py        # 内置分类常量（与 frontend/src/data/categories.ts 保持同步）
│   ├── ai.py                # AI 对话核心：知识库检索(RAG) + DeepSeek 调用 + 分类规则
│   └── routers/             # 路由层（接口定义）
│       ├── transactions.py  #   交易记录增删改查
│       ├── budgets.py       #   分类预算
│       ├── settings.py      #   应用设置
│       ├── knowledge.py     #   AI 分类知识库
│       ├── chat.py          #   AI 对话历史
│       ├── ai.py            #   AI 对话(/api/chat)与服务状态(/api/chat/status)
│       └── export.py        #   Excel 导出
├── frontend/                # React 前端
│   └── src/
│       ├── pages/           # 首页/记一笔/账单列表/统计图表/预算/设置
│       ├── components/      # AI 对话悬浮窗
│       ├── store/           # 数据层（调用后端 API）
│       └── data/            # 分类体系、主题
└── data/habaijizhang.db     # SQLite 数据库（首次启动自动创建）
```

## 运行命令

### 首次使用（只需一次）

```bash
# 1. 安装 Python 依赖
pip install -r requirements.txt

# 2. 安装前端依赖并构建
cd frontend
npm install
npm run build
cd ..
```

### 日常启动

```bash
python main.py
```

或者直接双击 `start.bat`，浏览器会自动打开 http://127.0.0.1:8000

> **AI 对话记账**（可选）：在项目根目录的 `.env` 文件里填入 `DEEPSEEK_API_KEY=sk-xxx`，启动时自动加载。不配置也能用，只是 AI 对话会提示"未配置"。系统环境变量同名时优先级更高。

### 开发调试

```bash
# 后端接口文档（启动后访问）
http://127.0.0.1:8000/docs

# 前端热更新开发模式（另开一个终端）
cd frontend
npm run dev
```

### 部署上线

- **局域网访问**（手机连同一 WiFi）：PowerShell 里 `$env:HABAI_HOST="0.0.0.0"; python main.py`（CMD 用 `set HABAI_HOST=0.0.0.0 && python main.py`），手机访问 `http://电脑IP:8000`
- **公网云服务器**：见 [deploy/部署说明.md](deploy/部署说明.md)，包含买服务器、一键部署脚本、Nginx 反向代理 + 基础认证、数据备份

## 功能清单

- 支出/收入记账（12 大类支出 + 8 类收入，二级分类）
- 账单列表（筛选、搜索、删除、Excel 导出）
- 月度预算管理（分类预算 + AI 追加/减少预算）
- 统计图表（分类占比饼图 + 近 6 个月收支柱状图）
- AI 对话记账（DeepSeek，知识库/关键词快速识别 → LLM → 交互式问卷兜底，知识库自动学习）
- 6 套主题皮肤（含暗黑模式）
