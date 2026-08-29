export interface KnowledgeEntry {
  keyword: string;
  categoryId: string;
  subcategoryId: string;
  type: 'expense' | 'income';
}

// 从文本中提取物品关键词
function extractKeyword(text: string): string {
  return text
    .replace(/\d+(\.\d+)?/g, '')           // 去数字
    .replace(/[元块]$/, '')                 // 去结尾的"元""块"
    .replace(/[了买了花了]/g, '')           // 去"买了""花了"
    .replace(/[的得地]/g, '')
    .trim();
}

export async function lookupKnowledge(text: string): Promise<KnowledgeEntry | null> {
  const kw = extractKeyword(text);
  if (!kw) return null;

  const res = await fetch(`/api/knowledge/${encodeURIComponent(kw)}`);
  if (res.status === 404) return null;
  const data = await res.json();
  return {
    keyword: data.keyword,
    categoryId: data.category_id,
    subcategoryId: data.subcategory_id,
    type: data.type,
  };
}

export async function saveKnowledge(text: string, entry: KnowledgeEntry): Promise<void> {
  const kw = extractKeyword(text);
  if (!kw) return;

  await fetch(`/api/knowledge/${encodeURIComponent(kw)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category_id: entry.categoryId,
      subcategory_id: entry.subcategoryId,
      type: entry.type,
    }),
  });
}
