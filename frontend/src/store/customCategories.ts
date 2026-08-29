import type { CustomCategory } from '../types';

const API = '/api';

interface ApiCustomCategory {
  id: string;
  type: string;
  name: string;
  icon: string;
  parent_id: string | null;
  created_at: string;
}

function fromApi(a: ApiCustomCategory): CustomCategory {
  return {
    id: a.id,
    type: a.type as CustomCategory['type'],
    name: a.name,
    icon: a.icon,
    parentId: a.parent_id,
  };
}

export async function getCustomCategories(): Promise<CustomCategory[]> {
  const res = await fetch(`${API}/custom-categories`);
  const list = (await res.json()) as ApiCustomCategory[];
  return list.map(fromApi);
}

export async function addCustomCategory(data: {
  type: 'expense' | 'income';
  name: string;
  parentId?: string | null;
}): Promise<CustomCategory> {
  const res = await fetch(`${API}/custom-categories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: data.type,
      name: data.name,
      parent_id: data.parentId ?? null,
    }),
  });
  return fromApi(await res.json());
}
