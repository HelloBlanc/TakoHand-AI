import type { Transaction, CategoryBudget } from '../types';

const API = '/api';

interface ApiTransaction {
  id: string;
  type: string;
  amount: number;
  category_id: string;
  subcategory_id: string;
  date: string;
  note: string;
  created_at: string;
}

// 前端用驼峰命名，后端接口用下划线命名，这里做转换
function toApi(t: Transaction): ApiTransaction {
  return {
    id: t.id,
    type: t.type,
    amount: t.amount,
    category_id: t.categoryId,
    subcategory_id: t.subcategoryId,
    date: t.date,
    note: t.note,
    created_at: t.createdAt,
  };
}

function fromApi(a: ApiTransaction): Transaction {
  return {
    id: a.id,
    type: a.type as Transaction['type'],
    amount: a.amount,
    categoryId: a.category_id,
    subcategoryId: a.subcategory_id,
    date: a.date,
    note: a.note,
    createdAt: a.created_at,
  };
}

// ====== 交易记录 ======

export async function getTransactions(): Promise<Transaction[]> {
  const res = await fetch(`${API}/transactions`);
  const list = (await res.json()) as ApiTransaction[];
  return list.map(fromApi);
}

export async function addTransaction(t: Transaction): Promise<void> {
  await fetch(`${API}/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toApi(t)),
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await fetch(`${API}/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function updateTransaction(t: Transaction): Promise<void> {
  await fetch(`${API}/transactions/${encodeURIComponent(t.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toApi(t)),
  });
}

// ====== 分类预算 ======

export async function getCategoryBudgets(): Promise<CategoryBudget[]> {
  const res = await fetch(`${API}/budgets`);
  const list = (await res.json()) as { category_id: string; amount: number }[];
  return list.map((b) => ({ categoryId: b.category_id, amount: b.amount }));
}

export async function saveCategoryBudgets(budgets: CategoryBudget[]): Promise<void> {
  await fetch(`${API}/budgets`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(budgets.map((b) => ({ category_id: b.categoryId, amount: b.amount }))),
  });
}
