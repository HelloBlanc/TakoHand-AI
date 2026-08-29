import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Statistic, Row, Col, Table, Tag, Button, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getTransactions, getCategoryBudgets } from '../store/db';
import { getCategoryById, getSubcategoryName } from '../data/categories';
import { themes, defaultTheme } from '../data/themes';
import { getSettings } from '../store/settings';
import type { Transaction } from '../types';
import { useDataRefresh } from '../store/DataContext';

const { Title, Text } = Typography;

export default function Home() {
  const navigate = useNavigate();
  const { refreshKey } = useDataRefresh();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthExpense, setMonthExpense] = useState(0);
  const [monthIncome, setMonthIncome] = useState(0);
  const [budgetAmount, setBudgetAmount] = useState(0);
  const [primaryColor, setPrimaryColor] = useState('#38B2AC');
  const [cardBg, setCardBg] = useState('#FFFCF9');
  const [dark, setDark] = useState(false);

  useEffect(() => {
    loadData();
    getSettings().then((s) => {
      const t = themes[s.theme || defaultTheme];
      setPrimaryColor(t.tokens.colorPrimary);
      setCardBg(t.tokens.colorBgContainer);
      setDark(s.theme === 'dark' || s.theme === 'halloween');
    });
  }, [refreshKey]);

  async function loadData() {
    const all = await getTransactions();
    setTransactions(all);

    // 本月统计
    const now = dayjs();
    const thisMonth = all.filter((t) => {
      const d = dayjs(t.date);
      return d.year() === now.year() && d.month() === now.month();
    });
    setMonthExpense(thisMonth.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0));
    setMonthIncome(thisMonth.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0));

    // 预算
    const budgets = await getCategoryBudgets();
    const total = budgets.reduce((s, b) => s + b.amount, 0);
    setBudgetAmount(total);
  }

  const recentRecords = transactions.slice(0, 10);

  const columns = [
    {
      title: '日期', dataIndex: 'date', width: 110,
      render: (v: string) => dayjs(v).format('MM-DD'),
    },
    {
      title: '类型', dataIndex: 'type', width: 70,
      render: (v: string) => (
        <Tag color={v === 'expense' ? 'red' : 'green'}>{v === 'expense' ? '支出' : '收入'}</Tag>
      ),
    },
    {
      title: '分类', width: 140,
      render: (_: unknown, r: Transaction) => {
        const cat = getCategoryById(r.categoryId);
        const sub = getSubcategoryName(r.categoryId, r.subcategoryId);
        return `${cat?.icon ?? ''} ${cat?.name ?? ''} - ${sub}`;
      },
    },
    {
      title: '金额', dataIndex: 'amount', width: 100,
      render: (v: number, r: Transaction) => (
        <span style={{ color: r.type === 'expense' ? '#ff4d4f' : '#52c41a', fontWeight: 'bold' }}>
          {r.type === 'expense' ? '-' : '+'}¥{v.toFixed(2)}
        </span>
      ),
    },
    { title: '备注', dataIndex: 'note', ellipsis: true },
  ];

  const budgetPercent = budgetAmount > 0 ? Math.round((monthExpense / budgetAmount) * 100) : 0;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>📊 {dayjs().format('YYYY年M月')} 概览</Title>
        <Button type="primary" icon={<PlusOutlined />} size="large" onClick={() => navigate('/add')}>
          记一笔
        </Button>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={12} md={6}>
          <Card>
            <Statistic title={<span style={{ color: dark ? '#CBD5E1' : undefined }}>本月支出</span>} value={monthExpense} precision={2} prefix="¥" valueStyle={{ color: '#ff4d4f' }} />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card>
            <Statistic title={<span style={{ color: dark ? '#CBD5E1' : undefined }}>本月收入</span>} value={monthIncome} precision={2} prefix="¥" valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card>
            <Statistic
              title={<span style={{ color: dark ? '#CBD5E1' : undefined }}>预算剩余</span>}
              value={budgetAmount > 0 ? budgetAmount - monthExpense : monthIncome - monthExpense}
              precision={2} prefix="¥"
              valueStyle={(budgetAmount > 0 ? budgetAmount - monthExpense : monthIncome - monthExpense) < 0 ? { color: '#ff4d4f' } : undefined}
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div style={{
            height: '100%', borderRadius: 16, overflow: 'hidden',
            background: cardBg,
            position: 'relative',
          }}>
            {/* 底部填充层 */}
            {budgetAmount > 0 && (
              <div style={{
                position: 'absolute', bottom: 0, left: 0, right: 0,
                height: `${Math.min(budgetPercent, 100)}%`,
                background: `linear-gradient(to top, ${primaryColor}33, ${primaryColor}11)`,
                transition: 'height 0.6s ease',
                zIndex: 0,
              }} />
            )}
            {/* 内容层 */}
            <div style={{ position: 'relative', zIndex: 1, padding: 24 }}>
              {budgetAmount > 0 ? (
                <Statistic
                  title={<span style={{ color: dark ? '#CBD5E1' : undefined, fontSize: 14 }}>月度预算</span>}
                  value={budgetAmount}
                  precision={2}
                  prefix="¥"
                />
              ) : (
                <>
                  <Text style={{ fontSize: 14, color: dark ? '#CBD5E1' : undefined }}>月度预算</Text>
                  <div style={{ fontSize: 24, fontWeight: 600, color: dark ? '#E2E8F0' : undefined }}>未设置</div>
                </>
              )}
            </div>
          </div>
        </Col>
      </Row>

      <Card title="📋 最近账单">
        <Table
          dataSource={recentRecords}
          columns={columns}
          rowKey="id"
          pagination={false}
          size="middle"
          locale={{ emptyText: '还没有记录，点击"记一笔"开始吧！' }}
        />
      </Card>
    </div>
  );
}
