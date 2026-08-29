"""TakoHand 后端压测脚本 (Locust)

用法:
  1. 先启动后端:      python main.py
  2. 安装 Locust:     pip install locust
  3. 启动压测控制台:   locust -f locustfile.py
  4. 浏览器打开 http://localhost:8089
     - Number of users: 并发用户数(如 50)
     - Spawn rate:      每秒启动的用户数(如 10)
     - Host:            http://127.0.0.1:8000
  5. 点 Start 开始,图表实时显示 RPS、响应时间、失败率

也可以命令行直接跑(不开网页):
  locust -f locustfile.py --host http://127.0.0.1:8000 -u 50 -r 10 -t 60s

注意: 压测会往账本写入大量测试数据,建议先备份 data/habaijizhang.db,
      测完把备份覆盖回去。
"""
import random
from datetime import date

from locust import HttpUser, between, task

EXPENSE_CHOICES = [
    ("food", "lunch"), ("food", "snacks"), ("transport", "ride_hailing"),
    ("shopping", "daily_necessities"), ("entertainment", "fitness"),
    ("healthcare", "medicine"), ("communication", "phone_bill"),
]

NOTES = ["午饭", "奶茶", "打车", "日用品", "健身", "买药", "话费"]


class TakoHandUser(HttpUser):
    # 每个虚拟用户两次操作之间随机等待 1~3 秒(想压得更狠可改成 constant(0))
    wait_time = between(1, 3)

    @task(5)
    def list_transactions(self):
        """查账单列表(最常用,权重最高)"""
        with self.client.get("/api/transactions", name="查账单列表", catch_response=True) as r:
            if r.status_code != 200:
                r.failure(f"查账单失败: {r.status_code}")

    @task(3)
    def create_transaction(self):
        """记一笔(写操作,重点观察 SQLite 并发锁)"""
        category_id, subcategory_id = random.choice(EXPENSE_CHOICES)
        payload = {
            "type": "expense",
            "amount": round(random.uniform(5, 200), 2),
            "category_id": category_id,
            "subcategory_id": subcategory_id,
            "date": date.today().isoformat(),
            "note": random.choice(NOTES),
        }
        with self.client.post("/api/transactions", json=payload, name="记一笔", catch_response=True) as r:
            if r.status_code != 200:
                r.failure(f"记一笔失败: {r.status_code} {r.text[:100]}")

    @task(1)
    def export_excel(self):
        """导出 Excel(CPU 密集,权重最低)"""
        rows = [
            {"date": date.today().isoformat(), "type": "expense", "category": "餐饮饮食",
             "subcategory": "午餐", "amount": 35.0, "note": "午饭"},
            {"date": date.today().isoformat(), "type": "income", "category": "工资",
             "subcategory": "基本工资", "amount": 8000.0, "note": ""},
        ]
        with self.client.post("/api/export", json=rows, name="导出Excel", catch_response=True) as r:
            if r.status_code != 200:
                r.failure(f"导出失败: {r.status_code}")

    @task(2)
    def list_budgets(self):
        """查预算"""
        with self.client.get("/api/budgets", name="查预算", catch_response=True) as r:
            if r.status_code != 200:
                r.failure(f"查预算失败: {r.status_code}")
