// 交易记录类型
export interface Transaction {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  categoryId: string;
  subcategoryId: string;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: string; // ISO 8601
}

// 分类预算
export interface CategoryBudget {
  categoryId: string;
  amount: number; // 该分类月度预算
}

// 分类
export interface Category {
  id: string;
  name: string;
  icon: string;
  subcategories: Subcategory[];
}

export interface Subcategory {
  id: string;
  name: string;
}

// 统计用
export interface MonthlyStats {
  year: number;
  month: number;
  totalExpense: number;
  totalIncome: number;
  categoryBreakdown: { categoryId: string; categoryName: string; amount: number; icon: string }[];
}

// LLM 解析结果（不含 id，确认后补全）
export interface ParsedTransaction {
  type: 'expense' | 'income';
  amount: number;
  categoryId: string;
  subcategoryId: string;
  date: string;
  note: string;
}

// 主题类型（定义在 data/themes.ts，此处重新导出方便引用）
import type { ThemeName } from '../data/themes';
export type { ThemeName };

// 用户个人资料
export interface UserProfile {
  nickname: string;
  avatarEmoji: string;
}

// 应用设置
export interface AppSettings {
  theme: ThemeName;
  profile: UserProfile;
  password?: string; // 锁屏密码，空字符串表示未设置
}

// AI 预算建议
export interface BudgetItem {
  categoryId: string;
  amount: number;
  reason: string;
}

export interface BudgetSuggestion {
  totalBudget: number;
  items: BudgetItem[];
  mode?: 'set' | 'add' | 'subtract'; // set=替换, add=追加, subtract=减少
}

// 自定义分类（用户自己添加的一级/二级分类）
export interface CustomCategory {
  id: string;
  type: 'expense' | 'income';
  name: string;
  icon: string;
  parentId: string | null; // null = 一级分类
}

// AI 对话（由后端 /api/chat 返回，原定义在 utils/llm.ts）
export interface SurveyOption {
  label: string;
  value: string;
}

export type LLMAction = 'record' | 'budget' | 'chat' | 'survey' | 'error';

export interface LLMResponse {
  action: LLMAction;
  data?: ParsedTransaction | BudgetSuggestion;
  content?: string;
  options?: SurveyOption[];
}
