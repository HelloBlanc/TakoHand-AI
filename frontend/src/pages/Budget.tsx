import { useEffect, useState } from 'react';
import { Card, InputNumber, Button, Select, Progress, message, Space, Typography, Statistic, Row, Col } from 'antd';
import { SaveOutlined, ThunderboltOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getCategoryBudgets, saveCategoryBudgets, getTransactions } from '../store/db';
import { getSettings } from '../store/settings';
import { expenseCategories } from '../data/categories';
import type { CategoryBudget } from '../types';
import { useDataRefresh } from '../store/DataContext';

const { Text, Title } = Typography;

export default function Budget() {
  const { refreshKey } = useDataRefresh();
  const [viewYear, setViewYear] = useState(dayjs().year());
  const [viewMonth, setViewMonth] = useState(dayjs().month() + 1);
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [spending, setSpending] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => { loadData(); getSettings().then(s => setDark(s.theme === 'dark' || s.theme === 'halloween')); }, [viewYear, viewMonth, refreshKey]);

  async function loadData() {
    const saved = await getCategoryBudgets();
    const map: Record<string, number> = {};
    saved.forEach((b) => { map[b.categoryId] = b.amount; });
    setBudgets(map);

    // 计算当月各分类支出
    const all = await getTransactions();
    const monthTx = all.filter((t) => {
      if (t.type !== 'expense') return false;
      const d = dayjs(t.date);
      return d.year() === viewYear && d.month() + 1 === viewMonth;
    });
    const spent: Record<string, number> = {};
    monthTx.forEach((t) => {
      spent[t.categoryId] = (spent[t.categoryId] || 0) + t.amount;
    });
    setSpending(spent);
  }

  function handleAmountChange(categoryId: string, value: number | null) {
    setBudgets((prev) => ({ ...prev, [categoryId]: value ?? 0 }));
  }

  async function handleSave() {
    const list: CategoryBudget[] = Object.entries(budgets)
      .filter(([, amount]) => amount > 0)
      .map(([categoryId, amount]) => ({ categoryId, amount }));
    setSaving(true);
    await saveCategoryBudgets(list);
    setSaving(false);
    message.success('分类预算已保存！');
  }

  async function handleAutoRecommend() {
    // 根据近 3 个月平均支出推荐预算
    const all = await getTransactions();
    const now = dayjs();
    const catSpending: Record<string, number[]> = {};

    for (let i = 0; i < 3; i++) {
      const target = now.subtract(i, 'month');
      const tx = all.filter((t) => {
        if (t.type !== 'expense') return false;
        const d = dayjs(t.date);
        return d.year() === target.year() && d.month() === target.month();
      });
      const monthMap: Record<string, number> = {};
      tx.forEach((t) => {
        monthMap[t.categoryId] = (monthMap[t.categoryId] || 0) + t.amount;
      });
      Object.entries(monthMap).forEach(([catId, amt]) => {
        if (!catSpending[catId]) catSpending[catId] = [];
        catSpending[catId].push(amt);
      });
    }

    const newBudgets: Record<string, number> = {};
    expenseCategories.forEach((cat) => {
      const history = catSpending[cat.id];
      if (history && history.length > 0) {
        const avg = history.reduce((s, v) => s + v, 0) / history.length;
        newBudgets[cat.id] = Math.ceil(avg / 10) * 10; // 向上取整到10
      }
    });
    setBudgets((prev) => ({ ...prev, ...newBudgets }));
    message.success('已根据近 3 个月平均支出推荐预算，请确认后点击保存');
  }

  const totalBudget = Object.values(budgets).reduce((s, v) => s + v, 0);
  const totalSpent = Object.values(spending).reduce((s, v) => s + v, 0);

  const years = Array.from({ length: 5 }, (_, i) => dayjs().year() - 2 + i);

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>💰 分类预算管理</Title>
        <Space>
          <Select value={viewYear} onChange={setViewYear} style={{ width: 90 }}
            options={years.map((y) => ({ label: `${y}年`, value: y }))} />
          <Select value={viewMonth} onChange={setViewMonth} style={{ width: 90 }}
            options={Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1}月`, value: i + 1 }))} />
        </Space>
      </div>

      {/* 总览卡片 */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title={<span style={{ color: dark ? '#CBD5E1' : undefined }}>预算总额</span>} value={totalBudget} precision={2} prefix="¥" />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title={<span style={{ color: dark ? '#CBD5E1' : undefined }}>本月已支出</span>} value={totalSpent} precision={2} prefix="¥"
              valueStyle={{ color: '#ff4d4f' }} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title={<span style={{ color: dark ? '#CBD5E1' : undefined }}>剩余</span>} value={totalBudget - totalSpent} precision={2} prefix="¥"
              valueStyle={{ color: totalBudget - totalSpent >= 0 ? '#52c41a' : '#ff4d4f' }} />
          </Card>
        </Col>
      </Row>

      {/* 分类预算列表 */}
      <Card
        title="各分类预算设置"
        extra={
          <Space>
            <Button icon={<ThunderboltOutlined />} onClick={handleAutoRecommend} size="small">
              智能推荐
            </Button>
            <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={saving} size="small">
              保存
            </Button>
          </Space>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* 表头 */}
          <div style={{ display: 'flex', alignItems: 'center', padding: '4px 0', borderBottom: dark ? '1px solid #334155' : '1px solid #e8e8e8' }}>
            <Text style={{ width: 160, fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>分类</Text>
            <Text style={{ width: 140, fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>预算 (¥)</Text>
            <Text style={{ flex: 1, fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>使用情况</Text>
            <Text style={{ width: 100, textAlign: 'right', fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>已花 / 剩余</Text>
          </div>

          {expenseCategories.map((cat) => {
            const budget = budgets[cat.id] || 0;
            const spent = spending[cat.id] || 0;
            const percent = budget > 0 ? Math.min(Math.round((spent / budget) * 100), 100) : 0;
            const remaining = budget - spent;
            const isOver = budget > 0 && spent > budget;

            return (
              <div key={cat.id} style={{
                display: 'flex', alignItems: 'center', padding: '8px 0',
                borderBottom: dark ? '1px solid #334155' : '1px solid #e8e8e8',
              }}>
                <div style={{ width: 160 }}>
                  <Text>{cat.icon} {cat.name}</Text>
                </div>
                <div style={{ width: 140 }}>
                  <InputNumber
                    value={budget || null}
                    onChange={(v) => handleAmountChange(cat.id, v)}
                    min={0}
                    precision={0}
                    placeholder="0"
                    style={{ width: 120 }}
                    prefix="¥"
                    size="small"
                  />
                </div>
                <div style={{ flex: 1, paddingRight: 12 }}>
                  {budget > 0 ? (
                    <Progress
                      percent={percent}
                      size="small"
                      strokeColor={isOver ? '#ff4d4f' : undefined}
                      showInfo={false}
                    />
                  ) : (
                    <Text style={{ fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>未设预算</Text>
                  )}
                </div>
                <div style={{ width: 120, textAlign: 'right', fontSize: 13 }}>
                  {budget > 0 ? (
                    <span>
                      <Text style={isOver ? { color: '#ff4d4f' } : undefined}>¥{spent.toFixed(0)}</Text>
                      <Text style={{ color: dark ? '#CBD5E1' : undefined }}> / </Text>
                      <Text style={{ color: remaining < 0 ? '#ff4d4f' : '#52c41a' }}>
                        {remaining >= 0 ? '¥' : '-¥'}{Math.abs(remaining).toFixed(0)}
                      </Text>
                      {isOver && <Text type="danger" style={{ fontSize: 11, marginLeft: 4 }}>超支</Text>}
                    </span>
                  ) : (
                    <Text style={{ fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>已花 ¥{spent.toFixed(0)}</Text>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
