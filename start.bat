@echo off
chcp 65001 >nul
cd /d %~dp0
REM AI 对话记账需要 DeepSeek API Key，请在项目根目录的 .env 文件中填入：
REM   DEEPSEEK_API_KEY=sk-你的Key
echo 正在启动TakoHand（Python 版），浏览器将自动打开...
python main.py
pause
