import { useEffect, useState } from 'react';
import { Card, Table, Tag, Button, Select, Popconfirm, Space, Typography, Input, message } from 'antd';
import { DeleteOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getTransactions, deleteTransaction } from '../store/db';
import { getCategoryById, getSubcategoryName, expenseCategories, incomeCategories } from '../data/categories';
import type { Transaction } from '../types';
import { useDataRefresh } from '../store/DataContext';

const { Title } = Typography;

export default function RecordList() {
  const { refreshKey } = useDataRefresh();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filtered, setFiltered] = useState<Transaction[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState('');

  useEffect(() => { loadData(); }, [refreshKey]);

  async function loadData() {
    const all = await getTransactions();
    setTransactions(all);
    applyFilters(all, typeFilter, categoryFilter, searchText);
  }

  function applyFilters(data: Transaction[], type: string, cat: string, search: string) {
    let result = data;
    if (type !== 'all') result = result.filter((t) => t.type === type);
    if (cat !== 'all') result = result.filter((t) => t.categoryId === cat);
    if (search) result = result.filter((t) => t.note.includes(search) || t.amount.toString().includes(search));
    setFiltered(result);
  }

  function handleTypeChange(v: string) { setTypeFilter(v); applyFilters(transactions, v, categoryFilter, searchText); }
  function handleCategoryChange(v: string) { setCategoryFilter(v); applyFilters(transactions, typeFilter, v, searchText); }
  function handleSearch(v: string) { setSearchText(v); applyFilters(transactions, typeFilter, categoryFilter, v); }

  async function handleDelete(id: string) {
    await deleteTransaction(id);
    loadData();
  }

  async function exportToExcel() {
    const rows = filtered.map((t) => {
      const cat = getCategoryById(t.categoryId);
      const sub = getSubcategoryName(t.categoryId, t.subcategoryId);
      return {
        date: t.date,
        type: t.type === 'expense' ? '支出' : '收入',
        category: cat?.name ?? '',
        subcategory: sub,
        amount: t.amount,
        note: t.note,
      };
    });
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rows),
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TakoHand_${dayjs().format('YYYY-MM-DD')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      message.success('导出成功！');
    } catch {
      message.error('导出失败，请重试');
    }
  }

  const allCategories = [...expenseCategories, ...incomeCategories];

  const columns = [
    { title: '日期', dataIndex: 'date', width: 110, sorter: (a: Transaction, b: Transaction) => a.date.localeCompare(b.date) },
    {
      title: '类型', dataIndex: 'type', width: 70,
      render: (v: string) => <Tag color={v === 'expense' ? 'red' : 'green'}>{v === 'expense' ? '支出' : '收入'}</Tag>,
    },
    {
      title: '分类', width: 150,
      render: (_: unknown, r: Transaction) => `${getCategoryById(r.categoryId)?.icon ?? ''} ${getSubcategoryName(r.categoryId, r.subcategoryId)}`,
    },
    {
      title: '金额', dataIndex: 'amount', width: 120,
      render: (v: number, r: Transaction) => (
        <span style={{ color: r.type === 'expense' ? '#ff4d4f' : '#52c41a', fontWeight: 'bold' }}>
          {r.type === 'expense' ? '-' : '+'}¥{v.toFixed(2)}
        </span>
      ),
    },
    { title: '备注', dataIndex: 'note', ellipsis: true },
    {
      title: '操作', width: 80,
      render: (_: unknown, r: Transaction) => (
        <Popconfirm title="确定删除？" onConfirm={() => handleDelete(r.id)}>
          <Button type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>📋 账单列表</Title>
        <Button onClick={exportToExcel}>导出 Excel</Button>
      </div>

      <Card>
        <Space style={{ marginBottom: 16 }} wrap>
          <Select value={typeFilter} onChange={handleTypeChange} style={{ width: 100 }}
            options={[{ label: '全部', value: 'all' }, { label: '支出', value: 'expense' }, { label: '收入', value: 'income' }]} />
          <Select value={categoryFilter} onChange={handleCategoryChange} style={{ width: 160 }}
            options={[{ label: '全部分类', value: 'all' }, ...allCategories.map((c) => ({ label: `${c.icon} ${c.name}`, value: c.id }))]} />
          <Input placeholder="搜索金额/备注" prefix={<SearchOutlined />} allowClear
            onChange={(e) => handleSearch(e.target.value)} style={{ width: 200 }} />
        </Space>

        <Table dataSource={filtered} columns={columns} rowKey="id" size="middle"
          pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
          locale={{ emptyText: '暂无记录' }} />
      </Card>
    </div>
  );
}
