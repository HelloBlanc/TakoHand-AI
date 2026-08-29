import { useEffect, useState } from 'react';
import { Card, Row, Col, Select, Space, Typography, Button } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import { Pie, Column } from '@ant-design/charts';
import dayjs from 'dayjs';
import { getTransactions } from '../store/db';
import { expenseCategories } from '../data/categories';
import { getSettings } from '../store/settings';
import type { Transaction } from '../types';
import { useDataRefresh } from '../store/DataContext';

const { Text, Title } = Typography;

export default function Statistics() {
  const { refreshKey } = useDataRefresh();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [year, setYear] = useState(dayjs().year());
  const [month, setMonth] = useState(dayjs().month() + 1);

  // 饼图悬停追踪
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    loadData();
    getSettings().then((s) => setDark(s.theme === 'dark' || s.theme === 'halloween'));
  }, [refreshKey]);

  async function loadData() {
    setTransactions(await getTransactions());
  }

  // 筛选选中月份的数据
  const monthData = transactions.filter((t) => {
    const d = dayjs(t.date);
    return d.year() === year && d.month() + 1 === month;
  });

  const expenses = monthData.filter((t) => t.type === 'expense');

  // 饼图数据：按一级分类汇总，附带每条明细，按金额降序排列
  const matchedIds = new Set<string>();
  const pieData = expenseCategories
    .map((cat) => {
      const catExpenses = expenses.filter((t) => t.categoryId === cat.id);
      catExpenses.forEach((t) => matchedIds.add(t.id));
      const amount = catExpenses.reduce((s, t) => s + t.amount, 0);
      const details = catExpenses
        .sort((a, b) => b.amount - a.amount)
        .map((t) => ({
          date: dayjs(t.date).format('MM-DD'),
          amount: t.amount,
          note: t.note || '',
        }));
      return { category: `${cat.icon} ${cat.name}`, amount, details };
    })
    .filter((d) => d.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  // 未匹配分类的支出归入"其他"
  const unmatched = expenses.filter((t) => !matchedIds.has(t.id));
  if (unmatched.length > 0) {
    const otherAmount = unmatched.reduce((s, t) => s + t.amount, 0);
    pieData.push({
      category: '📦 其他支出',
      amount: otherAmount,
      details: unmatched
        .sort((a, b) => b.amount - a.amount)
        .map((t) => ({
          date: dayjs(t.date).format('MM-DD'),
          amount: t.amount,
          note: t.note || '',
        })),
    });
    pieData.sort((a, b) => b.amount - a.amount);
  }

  // 月度趋势：最近6个月
  const last6Months: { month: string; expense: number; income: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = dayjs().subtract(i, 'month');
    const mData = transactions.filter((t) => {
      const td = dayjs(t.date);
      return td.year() === d.year() && td.month() === d.month();
    });
    last6Months.push({
      month: d.format('M月'),
      expense: mData.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      income: mData.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
    });
  }

  const columnData = last6Months.flatMap((m) => [
    { month: m.month, type: '支出', amount: m.expense },
    { month: m.month, type: '收入', amount: m.income },
  ]);

  const years = Array.from({ length: 5 }, (_, i) => dayjs().year() - 2 + i);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>📈 统计图表</Title>
        <Space>
          <Select value={year} onChange={setYear} options={years.map((y) => ({ label: `${y}年`, value: y }))} />
          <Select value={month} onChange={setMonth}
            options={Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1}月`, value: i + 1 }))} />
        </Space>
      </div>

      <Row gutter={16}>
        <Col xs={24} md={10} lg={8}>
          <Card title={`${year}年${month}月 支出分类占比（合计 ¥${expenses.reduce((s, t) => s + t.amount, 0).toFixed(2)}）`}>
            {pieData.length > 0 ? (
              <div>
                <Pie
                  theme={dark ? 'dark' : 'classic'}
                  data={pieData}
                  angleField="amount"
                  colorField="category"
                  radius={0.6}
                  label={false}
                  tooltip={{
                    title: 'category',
                    items: [{ channel: 'y', name: '合计', valueFormatter: (v: number) => `¥${v.toFixed(2)}` }],
                    style: dark ? { color: '#1E293B' } : undefined,
                  }}
                  legend={false}
                  height={240}
                  onReady={(plot) => {
                    const show = (ev: unknown) => {
                      const d = (ev as { data?: { data?: { category?: string | undefined } } })?.data?.data;
                      if (d?.category) setHoveredCat(d.category);
                    };
                    const toggle = (ev: unknown) => {
                      const d = (ev as { data?: { data?: { category?: string | undefined } } })?.data?.data;
                      if (d?.category) setHoveredCat((prev) => prev === d.category ? null : d.category!);
                    };
                    // 鼠标悬停或触摸时显示
                    const enterEvents = ['interval:mouseenter', 'element:mouseenter', 'interval:pointermove', 'element:pointermove'];
                    enterEvents.forEach((e) => { plot.on(e, show); try { plot.chart?.on?.(e, show); } catch { /* ignore */ } });
                    // 点击切换固定/取消
                    const clickEvents = ['interval:click', 'element:click'];
                    clickEvents.forEach((e) => { plot.on(e, toggle); try { plot.chart?.on?.(e, toggle); } catch { /* ignore */ } });
                    // 不监听 mouseleave，卡片不会自动消失，只能点X关闭或点其他扇区切换
                  }}
                />
                {/* 点击饼图扇区后显示明细卡片，点X关闭 */}
                {hoveredCat && pieData.filter((d) => d.category === hoveredCat).map((d) => (
                  <Card key={d.category} size="small" style={{ marginTop: 12 }}
                    title={d.category}
                    extra={<Button type="text" size="small" icon={<CloseOutlined />} onClick={() => setHoveredCat(null)} />}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {d.details.map((t, i) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', fontSize: 13 }}>
                          <Space size={12}>
                            <Text type="secondary" style={{ fontSize: 13 }}>{t.date}</Text>
                            <Text style={{ fontSize: 13 }}>{t.note || '-'}</Text>
                          </Space>
                          <span style={{ color: '#ff4d4f', fontWeight: 500 }}>¥{t.amount.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ textAlign: 'right', marginTop: 8, fontSize: 14, fontWeight: 'bold' }}>
                      合计：<span style={{ color: '#ff4d4f' }}>¥{d.amount.toFixed(2)}</span>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 80 }}><Text type="secondary">暂无数据</Text></div>
            )}
          </Card>
        </Col>
        <Col xs={24} md={14} lg={16}>
          <Card title="近6个月收支趋势">
            <Column
              theme={dark ? 'dark' : 'classic'}
              data={columnData}
              xField="month"
              yField="amount"
              colorField="type"
              group
              style={{ fillOpacity: 0.8 }}
              color={['#ff4d4f', '#52c41a']}
              height={240}
              axis={{
                x: { labelStyle: { fill: dark ? '#E2E8F0' : '#333' } },
                y: { labelStyle: { fill: dark ? '#E2E8F0' : '#333' }, grid: { stroke: dark ? '#334155' : '#f0f0f0' } },
              }}
            />
          </Card>
        </Col>
      </Row>

      <Card title={`${year}年${month}月 支出明细`} style={{ marginTop: 16 }}>
        {expenseCategories
          .map((cat) => {
            const catExpenses = expenses.filter((t) => t.categoryId === cat.id);
            const total = catExpenses.reduce((s, t) => s + t.amount, 0);
            return { cat, total, catExpenses };
          })
          .filter((d) => d.total > 0)
          .sort((a, b) => b.total - a.total)
          .map(({ cat, total, catExpenses }) => {
          return (
            <div key={cat.id} style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 'bold', marginBottom: 8 }}>{cat.icon} {cat.name}：¥{total.toFixed(2)}</div>
              {cat.subcategories.map((sub) => {
                const subTotal = catExpenses.filter((t) => t.subcategoryId === sub.id).reduce((s, t) => s + t.amount, 0);
                if (subTotal === 0) return null;
                return (
                  <div key={sub.id} style={{ display: 'flex', justifyContent: 'space-between', paddingLeft: 24, marginBottom: 4 }}>
                    <span>{sub.name}</span>
                    <span style={{ color: '#ff4d4f' }}>¥{subTotal.toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </Card>
    </div>
  );
}
