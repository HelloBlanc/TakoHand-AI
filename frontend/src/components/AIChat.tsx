import { useState, useEffect, useRef } from 'react';
import { Button, Modal, Input, Card, Tag, Typography, Space, message, Spin, DatePicker, InputNumber, Select } from 'antd';
import { RobotOutlined, SendOutlined, SettingOutlined, EditOutlined, CheckOutlined, CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { getSettings, getChatHistory, saveChatHistory, clearChatHistory } from '../store/settings';
import { sendChatMessage, getChatStatus } from '../store/chat';
import { addTransaction, saveCategoryBudgets, getCategoryBudgets } from '../store/db';
import { expenseCategories, incomeCategories, getCategoryById, getSubcategoryName, applyCustomCategories, isCustomCategory } from '../data/categories';
import { addCustomCategory, getCustomCategories } from '../store/customCategories';
import { saveKnowledge } from '../store/knowledge';
import type { ParsedTransaction, Transaction, BudgetSuggestion, LLMResponse } from '../types';
import { themes } from '../data/themes';
import dayjs from 'dayjs';
import { useDataRefresh } from '../store/DataContext';

const { Text } = Typography;

interface SurveyData {
  question: string;
  options: { label: string; value: string }[];
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  parsed?: ParsedTransaction;
  budgetSuggestion?: BudgetSuggestion;
  survey?: SurveyData;
  confirmed?: boolean;
  retryable?: boolean;
}

export default function AIChat() {
  const { triggerRefresh } = useDataRefresh();
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [primaryColor, setPrimaryColor] = useState('#38B2AC');
  const [dark, setDark] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showApiSetup, setShowApiSetup] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const dragMoved = useRef(false);
  const [btnPos, setBtnPos] = useState({ left: window.innerWidth - 88, top: window.innerHeight - 88 });

  // 预算快速问卷状态
  const [showSurvey, setShowSurvey] = useState(false);
  const [surveyBudget, setSurveyBudget] = useState(0);
  const [housing, setHousing] = useState('');
  const [transport, setTransport] = useState('');
  const [foodHabit, setFoodHabit] = useState('');
  const [transportFee, setTransportFee] = useState('');

  // 自定义分类弹窗
  const [customState, setCustomState] = useState<{ level: 'main' | 'sub'; type: 'expense' | 'income'; amount: number; categoryId: string | null } | null>(null);
  const [customName, setCustomName] = useState('');

  // 心跳检测：在线状态（checking/online/offline）
  const [onlineStatus, setOnlineStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  useEffect(() => {
    if (showModal) {
      loadTheme();
      loadHistory();
    }
  }, [showModal]);

  // 向后端探测 AI 服务状态（Key 是否配置 + DeepSeek 是否可达）
  async function checkStatus() {
    try {
      const s = await getChatStatus();
      setKeyConfigured(s.keyConfigured);
      setOnlineStatus(s.keyConfigured ? (s.apiOnline === true ? 'online' : s.apiOnline === false ? 'offline' : 'checking') : 'checking');
    } catch {
      setOnlineStatus('offline');
    }
  }

  // 心跳检测：弹窗打开时，每 30 秒探测一次
  useEffect(() => {
    if (!showModal) return;
    checkStatus();
    const timer = setInterval(checkStatus, 30000);
    return () => clearInterval(timer);
  }, [showModal]);

  // 消息变化时自动保存
  useEffect(() => {
    if (messages.length > 0) {
      saveChatHistory(messages);
    }
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'instant' });
  }, [messages]);

  async function loadHistory() {
    const history = await getChatHistory();
    if (history.length > 0) {
      setMessages(history);
    }
  }

  async function handleClearHistory() {
    await clearChatHistory();
    setMessages([]);
    message.success('对话历史已清除');
  }

  async function loadTheme() {
    const s = await getSettings();
    const t = themes[s.theme] || themes.cream;
    setPrimaryColor(t.tokens.colorPrimary);
    setDark(s.theme === 'dark' || s.theme === 'halloween');
  }

  // 检测预算请求类型和金额
  // 返回 null 表示不是预算请求
  // 返回 {mode, amount} 表示是预算请求
  function detectBudgetRequest(text: string): { mode: 'add' | 'set' | 'subtract'; amount: number } | null {
    // 加号/正号
    if (/\+/.test(text)) {
      const m = text.match(/(\d+)/);
      if (m) return { mode: 'add', amount: parseInt(m[1], 10) };
    }
    // 减号/负号
    if (/-/.test(text)) {
      const m = text.match(/(\d+)/);
      if (m) return { mode: 'subtract', amount: parseInt(m[1], 10) };
    }

    // 减少类：预算减/削减/减少/降低
    const subMatch = text.match(/(?:减|削减|减少|降低).*?(\d+)|(\d+).*?(?:削减|减少|降低)|预算.*?(?:减|削减).*?(\d+)/);
    if (subMatch) {
      const amount = parseInt(subMatch[1] || subMatch[2] || subMatch[3], 10);
      if (amount > 0) return { mode: 'subtract', amount };
    }

    // 追加类：预算加/追加/增加
    const addMatch = text.match(/(?:加|追加|增加).*?(\d+)|(\d+).*?(?:追加|增加)|预算.*?(?:加|追加).*?(\d+)/);
    if (addMatch) {
      const amount = parseInt(addMatch[1] || addMatch[2] || addMatch[3], 10);
      if (amount > 0) return { mode: 'add', amount };
    }

    // 新建类：制定/设置/分配/帮.*预算
    const patterns = [
      /预算.*?(\d+)/,
      /(\d+).*?预算/,
      /分配.*?(\d+)/,
      /(\d+).*?分配/,
    ];
    for (const p of patterns) {
      const m = text.match(p);
      if (m) return { mode: 'set', amount: parseInt(m[1], 10) };
    }
    return null;
  }

  // 直接创建追加/减少预算消息（不经过LLM）
  async function handleAdjustBudget(mode: 'add' | 'subtract', amount: number) {
    const existing = await getCategoryBudgets();
    const items = existing.map((b) => {
      const cat = expenseCategories.find((c) => c.id === b.categoryId);
      return {
        categoryId: b.categoryId,
        amount: 0,
        reason: `当前 ¥${b.amount}（${cat?.name || b.categoryId}）`,
      };
    });

    const suggestion: BudgetSuggestion = {
      mode,
      totalBudget: amount,
      items,
    };

    const label = mode === 'add' ? '追加' : '减少';
    setMessages((prev) => [...prev, { role: 'assistant', content: `${label}预算分配（可修改）`, budgetSuggestion: suggestion }]);
  }

  // 发送给 AI：用户消息已加入 messages，这里调用后端 /api/chat 并处理结果
  async function runChat(userText: string) {
    setLoading(true);
    try {
      const result = await sendChatMessage(userText);
      addAssistantMessage(result);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : '未知错误';
      setMessages((prev) => [...prev, { role: 'system', content: `❌ ${errMsg}`, retryable: true }]);
    } finally {
      setLoading(false);
    }
  }

  // 请求失败后重试：移除错误提示，原样重发最后一条用户消息（后端失败时不落库，语义一致）
  async function handleRetry() {
    if (loading) return;
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUserMsg) return;
    setMessages((prev) => prev.filter((m) => !(m.role === 'system' && m.retryable)));
    setLoading(true);
    try {
      const result = await sendChatMessage(lastUserMsg.content);
      addAssistantMessage(result);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : '未知错误';
      setMessages((prev) => [...prev, { role: 'system', content: `❌ ${errMsg}`, retryable: true }]);
    } finally {
      setLoading(false);
    }
  }

  // 提交问卷，组合答案发送给AI
  async function handleSubmitSurvey() {
    const parts: string[] = [];
    parts.push(`请帮我将总共${surveyBudget}元的月度预算分配到各支出分类。`);
    if (housing === 'rent') parts.push('我有房租或房贷需要预留。');
    if (housing === 'none') parts.push('我没有房租/房贷。');
    if (transport === 'drive') parts.push('我平时开车通勤。');
    if (transport === 'transit') parts.push('我坐地铁公交上下班。');
    if (transport === 'taxi') parts.push('我一般打车或网约车出行。');
    if (transport === 'bike') parts.push('我骑车或步行通勤，不需要交通预算。');
    if (transportFee === 'low') parts.push('每月交通费大概100以内。');
    if (transportFee === 'mid') parts.push('每月交通费大概100-300。');
    if (transportFee === 'high') parts.push('每月交通费大概300-600。');
    if (transportFee === 'veryHigh') parts.push('每月交通费大概600以上。');
    if (foodHabit === 'cook') parts.push('我主要自己做饭。');
    if (foodHabit === 'takeout') parts.push('我以外卖为主。');
    if (foodHabit === 'dining') parts.push('我经常在外面吃或聚餐。');
    if (foodHabit === 'mixed') parts.push('自己做饭和外卖/外食各一半。');

    const userMsg = parts.join(' ');
    setShowSurvey(false);

    setMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    runChat(userMsg);
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    if (!keyConfigured) {
      setShowApiSetup(true);
      return;
    }

    // 检测预算请求
    const budgetReq = detectBudgetRequest(text);
    if (budgetReq) {
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', content: text }]);
      if (budgetReq.mode === 'add' || budgetReq.mode === 'subtract') {
        // 追加/减少模式：直接用现有预算生成可编辑卡片
        handleAdjustBudget(budgetReq.mode, budgetReq.amount);
        return;
      }
      // 新建模式：显示快速问卷
      setSurveyBudget(budgetReq.amount);
      setHousing('');
      setTransport('');
      setFoodHabit('');
      setTransportFee('');
      setShowSurvey(true);
      return;
    }

    setInput('');
    setShowSurvey(false);
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    runChat(text);
  }

  async function handleConfirm(index: number, parsed: ParsedTransaction) {
    const t: Transaction = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      type: parsed.type,
      amount: parsed.amount,
      categoryId: parsed.categoryId,
      subcategoryId: parsed.subcategoryId,
      date: parsed.date,
      note: parsed.note,
      createdAt: new Date().toISOString(),
    };
    await addTransaction(t);

    // 保存到知识库，下次自动识别
    const userMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (userMsg) {
      await saveKnowledge(userMsg.content, {
        keyword: '',
        categoryId: parsed.categoryId,
        subcategoryId: parsed.subcategoryId,
        type: parsed.type,
      });
    }

    setMessages((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], confirmed: true };
      return next;
    });
    triggerRefresh();
    message.success('记账成功！');
  }

  function handleStartEdit(index: number) {
    setEditingIndex(index);
  }

  function handleCancelEdit() {
    setEditingIndex(null);
  }

  async function handleSaveEdit(index: number, parsed: ParsedTransaction) {
    const t: Transaction = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      type: parsed.type,
      amount: parsed.amount,
      categoryId: parsed.categoryId,
      subcategoryId: parsed.subcategoryId,
      date: parsed.date,
      note: parsed.note,
      createdAt: new Date().toISOString(),
    };
    await addTransaction(t);

    // 保存到知识库
    const userMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (userMsg) {
      await saveKnowledge(userMsg.content, {
        keyword: '',
        categoryId: parsed.categoryId,
        subcategoryId: parsed.subcategoryId,
        type: parsed.type,
      });
    }

    setMessages((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], confirmed: true };
      return next;
    });
    setEditingIndex(null);
    triggerRefresh();
    message.success('记账成功！');
  }

  async function handleApplyBudget(index: number, suggestion: BudgetSuggestion) {
    const newItems = suggestion.items.map((item) => ({
      categoryId: item.categoryId,
      amount: item.amount,
    }));

    if (suggestion.mode === 'add' || suggestion.mode === 'subtract') {
      // 追加/减少模式：加载现有预算，累加或扣减金额
      const existing = await getCategoryBudgets();
      const existingMap: Record<string, number> = {};
      existing.forEach((b) => { existingMap[b.categoryId] = b.amount; });

      const sign = suggestion.mode === 'subtract' ? -1 : 1;
      newItems.forEach((item) => {
        existingMap[item.categoryId] = Math.max(0, (existingMap[item.categoryId] || 0) + sign * item.amount);
      });

      const merged = Object.entries(existingMap).map(([categoryId, amount]) => ({
        categoryId,
        amount,
      }));
      await saveCategoryBudgets(merged);
    } else {
      // 替换模式（默认）：直接用新方案覆盖
      await saveCategoryBudgets(newItems);
    }

    setMessages((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], confirmed: true };
      return next;
    });
    triggerRefresh();
    message.success(suggestion.mode === 'add' ? '预算已追加！可前往预算管理页面查看' : '预算方案已应用！可前往预算管理页面查看');
  }

  // 从原始消息提取备注
  function extractNote(): string {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    const text = lastUserMsg?.content || '';
    return text.replace(/\d+(\.\d+)?/g, '').replace(/[元块]$/, '').trim() || '';
  }

  // 用户点击AI问卷选项
  async function handleSurveyClick(optionValue: string) {
    // 选了一级分类 → 展示二级分类让用户选
    if (optionValue.startsWith('__category:')) {
      const parts = optionValue.split(':');
      const type = parts[1] as 'income' | 'expense';
      const amount = parseFloat(parts[2]);
      const categoryId = parts[3];

      setMessages((prev) => prev.map((m) => {
        if (m.survey && !m.confirmed) return { ...m, confirmed: true };
        return m;
      }));

      const allCats = type === 'income' ? incomeCategories : expenseCategories;
      const cat = allCats.find((c) => c.id === categoryId);
      // 自定义一级分类（哪怕只有「通用」一个二级）也要展示二级选择，方便添加具体分类
      if (cat && (cat.subcategories.length > 1 || isCustomCategory(categoryId))) {
        const typeLabel = type === 'income' ? '收入' : '支出';
        setMessages((prev) => [...prev, {
          role: 'assistant',
          content: '',
          survey: {
            question: `这是一笔${typeLabel} ¥${amount}，请选择具体分类：`,
            options: [
              ...cat.subcategories.map((sub) => ({
                label: `${sub.name}`,
                value: `__sub:${type}:${amount}:${categoryId}:${sub.id}`,
              })),
              { label: '➕ 添加自定义二级分类', value: `__custom_sub:${type}:${amount}:${categoryId}` },
            ],
          },
        }]);
        return;
      }

      // 只有一个子分类或无子分类，直接用
      const subId = cat?.subcategories?.[0]?.id || categoryId;
      const note = extractNote();
      const parsed: ParsedTransaction = { type, amount, categoryId, subcategoryId: subId, date: dayjs().format('YYYY-MM-DD'), note };
      setMessages((prev) => [...prev, { role: 'assistant', content: '', parsed }]);
      return;
    }

    // 选了二级分类 → 直接确认记账
    if (optionValue.startsWith('__sub:')) {
      const parts = optionValue.split(':');
      const type = parts[1] as 'income' | 'expense';
      const amount = parseFloat(parts[2]);
      const categoryId = parts[3];
      const subcategoryId = parts[4];

      setMessages((prev) => prev.map((m) => {
        if (m.survey && !m.confirmed) return { ...m, confirmed: true };
        return m;
      }));

      const note = extractNote();
      const parsed: ParsedTransaction = { type, amount, categoryId, subcategoryId, date: dayjs().format('YYYY-MM-DD'), note };
      setMessages((prev) => [...prev, { role: 'assistant', content: '', parsed }]);
      return;
    }

    // 自定义一级分类：__custom_main:type:amount
    if (optionValue.startsWith('__custom_main:')) {
      const parts = optionValue.split(':');
      setCustomState({ level: 'main', type: parts[1] as 'expense' | 'income', amount: parseFloat(parts[2]), categoryId: null });
      setCustomName('');
      return;
    }

    // 自定义二级分类：__custom_sub:type:amount:categoryId
    if (optionValue.startsWith('__custom_sub:')) {
      const parts = optionValue.split(':');
      setCustomState({ level: 'sub', type: parts[1] as 'expense' | 'income', amount: parseFloat(parts[2]), categoryId: parts[3] });
      setCustomName('');
      return;
    }

    // 普通问卷选项（AI 直接返回的 survey）
    setMessages((prev) => prev.map((m) => {
      if (m.survey && !m.confirmed) return { ...m, confirmed: true };
      return m;
    }));

    const prevMsgs = [...messages];
    let combinedMsg = optionValue;
    const lastUserMsg = [...prevMsgs].reverse().find((m) => m.role === 'user');
    if (lastUserMsg) {
      const hasAmount = /(\d+)/.test(lastUserMsg.content);
      if (hasAmount && optionValue.length < 30) {
        combinedMsg = `${lastUserMsg.content}，分类选${optionValue}`;
      }
    }

    setMessages((prev) => [...prev, { role: 'user', content: combinedMsg }]);
    runChat(combinedMsg);
  }

  // 确认添加自定义分类并生成记账确认卡片
  async function handleAddCustom() {
    if (!customState) return;
    const name = customName.trim();
    if (!name) {
      message.warning('请输入分类名称');
      return;
    }

    let categoryId = customState.categoryId ?? '';
    let subcategoryId = '';

    if (customState.level === 'main') {
      const main = await addCustomCategory({ type: customState.type, name });
      categoryId = main.id;
      const sub = await addCustomCategory({ type: customState.type, name: '通用', parentId: main.id });
      subcategoryId = sub.id;
    } else {
      const sub = await addCustomCategory({ type: customState.type, name, parentId: customState.categoryId });
      subcategoryId = sub.id;
    }

    // 刷新内存中的分类列表，让新分类立刻出现在问卷、记一笔、统计里
    applyCustomCategories(await getCustomCategories());

    setMessages((prev) => prev.map((m) => {
      if (m.survey && !m.confirmed) return { ...m, confirmed: true };
      return m;
    }));

    const note = extractNote();
    const parsed: ParsedTransaction = { type: customState.type, amount: customState.amount, categoryId, subcategoryId, date: dayjs().format('YYYY-MM-DD'), note };
    setMessages((prev) => [...prev, { role: 'assistant', content: `已添加自定义分类「${name}」，请确认记账：`, parsed }]);
    setCustomState(null);
    setCustomName('');
  }

  async function addAssistantMessage(result: LLMResponse) {
    if (result.action === 'record' && result.data) {
      setMessages((prev) => [...prev, { role: 'assistant', content: '', parsed: result.data as ParsedTransaction }]);
    } else if (result.action === 'budget' && result.data) {
      const suggestion = result.data as BudgetSuggestion;
      if (suggestion.mode === 'add' || suggestion.mode === 'subtract') {
        // 追加/减少模式：加载现有预算，默认全部为0，让用户自行分配
        const existing = await getCategoryBudgets();
        const existingMap: Record<string, number> = {};
        existing.forEach((b) => { existingMap[b.categoryId] = b.amount; });

        if (Object.keys(existingMap).length > 0) {
          const items = Object.entries(existingMap).map(([catId, currentAmount]) => ({
            categoryId: catId,
            amount: 0,
            reason: `当前 ¥${currentAmount}`,
          }));
          suggestion.items = items;
        }
      }
      const modeLabel = suggestion.mode === 'add' ? '追加' : suggestion.mode === 'subtract' ? '减少' : '调整';
      setMessages((prev) => [...prev, { role: 'assistant', content: `${modeLabel}预算分配（可修改）`, budgetSuggestion: suggestion }]);
    } else if (result.action === 'survey' && result.content && result.options) {
      setMessages((prev) => [...prev, { role: 'assistant', content: '', survey: { question: result.content!, options: result.options! } }]);
    } else {
      setMessages((prev) => [...prev, { role: 'assistant', content: result.content || '好的' }]);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const allCategories = [...expenseCategories, ...incomeCategories];

  // ====== 渲染函数 ======

  function renderParsedCard(parsed: ParsedTransaction, index: number, confirmed: boolean) {
    const cat = getCategoryById(parsed.categoryId);
    const subName = getSubcategoryName(parsed.categoryId, parsed.subcategoryId);
    const isEditing = editingIndex === index;

    if (isEditing) {
      return <EditForm parsed={parsed} index={index} onSave={handleSaveEdit} onCancel={handleCancelEdit} />;
    }

    return (
      <Card
        size="small"
        style={{ marginTop: 8 }}
        title={
          <Space>
            <span>📋 请确认记账信息</span>
            {confirmed && <Tag color="success">已记账</Tag>}
          </Space>
        }
        extra={
          !confirmed && (
            <Button type="text" icon={<EditOutlined />} onClick={() => handleStartEdit(index)}>
              修改
            </Button>
          )
        }
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 14 }}>
          <Text style={{ color: dark ? '#CBD5E1' : undefined }}>类型：</Text>
          <Tag color={parsed.type === 'expense' ? 'red' : 'green'} style={{ width: 'fit-content' }}>
            {parsed.type === 'expense' ? '支出' : '收入'}
          </Tag>

          <Text style={{ color: dark ? '#CBD5E1' : undefined }}>金额：</Text>
          <Text strong style={{ color: parsed.type === 'expense' ? '#ff4d4f' : '#52c41a' }}>
            ¥{parsed.amount.toFixed(2)}
          </Text>

          <Text style={{ color: dark ? '#CBD5E1' : undefined }}>分类：</Text>
          <Text>{cat?.icon} {cat?.name} - {subName || parsed.subcategoryId}</Text>

          <Text style={{ color: dark ? '#CBD5E1' : undefined }}>日期：</Text>
          <Text>{parsed.date}</Text>

          {parsed.note && (
            <>
              <Text style={{ color: dark ? '#CBD5E1' : undefined }}>备注：</Text>
              <Text>{parsed.note}</Text>
            </>
          )}
        </div>

        {!confirmed && (
          <div style={{ marginTop: 12, textAlign: 'right' }}>
            <Button type="primary" icon={<CheckOutlined />} onClick={() => handleConfirm(index, parsed)}>
              确认记账
            </Button>
          </div>
        )}
      </Card>
    );
  }

  function renderBudgetCard(suggestion: BudgetSuggestion, index: number, confirmed: boolean) {
    const totalAllocated = suggestion.items.reduce((s, item) => s + item.amount, 0);

    return (
      <Card
        size="small"
        style={{ marginTop: 8 }}
        title={
          <Space wrap>
            <span>{suggestion.mode === 'add' ? '📈 追加预算' : suggestion.mode === 'subtract' ? '📉 减少预算' : '💰 预算分配方案'}</span>
            <Tag color={suggestion.mode === 'subtract' ? 'red' : 'blue'}>
              {suggestion.mode === 'add' ? `追加 ¥${suggestion.totalBudget}` : suggestion.mode === 'subtract' ? `减少 ¥${suggestion.totalBudget}` : `总额 ¥${suggestion.totalBudget}`}
            </Tag>
            {(suggestion.mode === 'add' || suggestion.mode === 'subtract') && (
              <Text style={{ fontSize: 12, color: suggestion.totalBudget - totalAllocated > 0 ? '#faad14' : '#52c41a' }}>
                剩余未分配 ¥{suggestion.totalBudget - totalAllocated}
              </Text>
            )}
            {confirmed && <Tag color="success">已应用</Tag>}
          </Space>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {suggestion.items.map((item, idx) => {
            const cat = expenseCategories.find((c) => c.id === item.categoryId);
            const percent = Math.round((item.amount / suggestion.totalBudget) * 100);
            return (
              <div key={item.categoryId} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Text style={{ width: 80, fontSize: 13 }}>{cat?.icon} {cat?.name}</Text>
                {(suggestion.mode === 'add' || suggestion.mode === 'subtract') && !confirmed ? (
                  <InputNumber
                    size="small"
                    value={item.amount}
                    min={0}
                    max={suggestion.totalBudget}
                    prefix={suggestion.mode === 'subtract' ? '-¥' : '+¥'}
                    onChange={(v) => {
                      const newItems = [...suggestion.items];
                      newItems[idx] = { ...newItems[idx], amount: v || 0 };
                      suggestion.items = newItems;
                      setMessages((prev) => {
                        const next = [...prev];
                        next[index] = { ...next[index], budgetSuggestion: { ...suggestion } };
                        return next;
                      });
                    }}
                    style={{ width: 80 }}
                  />
                ) : (
                  <Text strong style={{ width: 70, textAlign: 'right', color: primaryColor, fontSize: 13 }}>
                    ¥{item.amount}
                  </Text>
                )}
                <Text style={{ fontSize: 11, width: 35, color: dark ? '#94A3B8' : undefined }}>{percent}%</Text>
                <Text style={{ fontSize: 11, flex: 1, color: dark ? '#94A3B8' : undefined }}>{item.reason}</Text>
              </div>
            );
          })}
        </div>

        {!confirmed && (
          <div style={{ marginTop: 12, textAlign: 'right' }}>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              onClick={() => handleApplyBudget(index, suggestion)}
            >
              应用此预算
            </Button>
          </div>
        )}
      </Card>
    );
  }

  const catOptions = allCategories.map((c) => ({
    label: `${c.icon} ${c.name}`,
    value: c.id,
  }));

  function EditForm({ parsed, index, onSave, onCancel }: {
    parsed: ParsedTransaction;
    index: number;
    onSave: (i: number, p: ParsedTransaction) => void;
    onCancel: () => void;
  }) {
    const [editType, setEditType] = useState(parsed.type);
    const [editAmount, setEditAmount] = useState(parsed.amount);
    const [editCatId, setEditCatId] = useState(parsed.categoryId);
    const [editSubId, setEditSubId] = useState(parsed.subcategoryId);
    const [editDate, setEditDate] = useState(parsed.date);
    const [editNote, setEditNote] = useState(parsed.note);

    const editCat = allCategories.find((c) => c.id === editCatId);
    const editSubs = editCat?.subcategories ?? [];
    const validSubId = editSubs.find((s) => s.id === editSubId) ? editSubId : editSubs[0]?.id ?? '';

    const [showAddSub, setShowAddSub] = useState(false);
    const [newSubName, setNewSubName] = useState('');
    const [savingSub, setSavingSub] = useState(false);

    async function handleAddSub() {
      const name = newSubName.trim();
      if (!name) {
        message.warning('请输入分类名称');
        return;
      }
      setSavingSub(true);
      try {
        const sub = await addCustomCategory({ type: editType, name, parentId: editCatId });
        applyCustomCategories(await getCustomCategories());
        setEditSubId(sub.id);
        setShowAddSub(false);
        setNewSubName('');
        message.success(`已添加分类「${name}」`);
      } finally {
        setSavingSub(false);
      }
    }

    function handleSave() {
      const finalSubId = editSubs.find((s) => s.id === validSubId) ? validSubId : editSubs[0]?.id ?? 'other_expense';
      onSave(index, {
        type: editType,
        amount: editAmount,
        categoryId: editCatId,
        subcategoryId: finalSubId,
        date: editDate,
        note: editNote,
      });
    }

    return (
      <Card size="small" style={{ marginTop: 8 }} title="✏️ 修改记账信息">
        <Space direction="vertical" style={{ width: '100%' }} size="small">
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>类型</Text>
            <Select value={editType} onChange={(v) => { setEditType(v); setEditCatId(''); }}
              style={{ width: '100%' }}
              options={[
                { label: '💰 支出', value: 'expense' },
                { label: '💵 收入', value: 'income' },
              ]} />
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>金额</Text>
            <InputNumber value={editAmount} onChange={(v) => setEditAmount(v ?? 0)}
              style={{ width: '100%' }} min={0.01} precision={2} />
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>一级分类</Text>
            <Select value={editCatId} onChange={(v) => { setEditCatId(v); setEditSubId(''); }}
              style={{ width: '100%' }} options={catOptions} />
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>二级分类</Text>
            <Space.Compact style={{ width: '100%' }}>
              <Select value={validSubId} onChange={(v) => setEditSubId(v)}
                style={{ width: '100%' }} disabled={!editCatId}
                options={editSubs.map((s) => ({ label: s.name, value: s.id }))} />
              <Button icon={<PlusOutlined />} title="添加自定义二级分类"
                disabled={!editCatId}
                onClick={() => { setShowAddSub(true); setNewSubName(''); }} />
            </Space.Compact>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>日期</Text>
            <DatePicker value={dayjs(editDate)} onChange={(d) => setEditDate(d?.format('YYYY-MM-DD') ?? parsed.date)}
              style={{ width: '100%' }} />
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>备注</Text>
            <Input value={editNote} onChange={(e) => setEditNote(e.target.value)} />
          </div>
        </Space>
        <div style={{ marginTop: 12, textAlign: 'right' }}>
          <Space>
            <Button icon={<CloseOutlined />} onClick={onCancel}>取消</Button>
            <Button type="primary" icon={<CheckOutlined />} onClick={handleSave}>保存记账</Button>
          </Space>
        </div>

        <Modal
          title="➕ 添加自定义二级分类"
          open={showAddSub}
          onOk={handleAddSub}
          onCancel={() => { setShowAddSub(false); setNewSubName(''); }}
          okText="添加"
          cancelText="取消"
          confirmLoading={savingSub}
          width={400}
        >
          <div style={{ marginBottom: 8 }}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              在「{editCat?.name}」下新建一个二级分类
            </Text>
          </div>
          <Input
            value={newSubName}
            onChange={(e) => setNewSubName(e.target.value)}
            onPressEnter={handleAddSub}
            placeholder="输入分类名称，例如：球馆门票"
            maxLength={12}
            autoFocus
          />
        </Modal>
      </Card>
    );
  }

  // ====== 拖拽逻辑 ======
  const MOVED_THRESHOLD = 4;
  const btnPosRef = useRef(btnPos);
  btnPosRef.current = btnPos;

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    dragMoved.current = false;
    dragStart.current = {
      x: e.clientX - btnPosRef.current.left,
      y: e.clientY - btnPosRef.current.top,
    };
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      const left = e.clientX - dragStart.current.x;
      const top = e.clientY - dragStart.current.y;
      const dx = Math.abs(left - btnPosRef.current.left);
      const dy = Math.abs(top - btnPosRef.current.top);
      if (dx > MOVED_THRESHOLD || dy > MOVED_THRESHOLD) dragMoved.current = true;
      setBtnPos({
        left: Math.max(0, Math.min(window.innerWidth - 56, left)),
        top: Math.max(0, Math.min(window.innerHeight - 56, top)),
      });
    };
    const onUp = () => { dragging.current = false; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  function handleBtnClick() {
    if (!dragMoved.current) setShowModal(true);
  }

  // ====== 主渲染 ======

  return (
    <>
      <div
        onMouseDown={handleMouseDown}
        onClick={handleBtnClick}
        style={{
          position: 'fixed',
          left: btnPos.left,
          top: btnPos.top,
          width: 56,
          height: 56,
          zIndex: 1000,
          cursor: 'grab',
          userSelect: 'none',
          transition: 'none',
        }}
      >
        <Button
          type="primary"
          shape="circle"
          size="large"
          icon={<RobotOutlined style={{ fontSize: 24, pointerEvents: 'none' }} />}
          style={{
            width: 56,
            height: 56,
            boxShadow: `0 4px 16px ${primaryColor}4D`,
            pointerEvents: 'none',
          }}
        />
      </div>

      <Modal
        title={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingRight: 8 }}>
            <Space>
              <span>🤖 AI 对话记账</span>
              {!keyConfigured && <Tag color="warning">服务器未配置AI</Tag>}
              {keyConfigured && (
                <span style={{
                  fontSize: 12,
                  color: onlineStatus === 'online' ? '#52c41a' : onlineStatus === 'offline' ? '#ff4d4f' : '#faad14',
                }}>
                  {onlineStatus === 'online' ? '🟢 已连接' : onlineStatus === 'offline' ? '🔴 已断开' : '🟡 检测中'}
                </span>
              )}
            </Space>
            <Space>
              {messages.length > 0 && (
                <Button type="text" size="small" onClick={handleClearHistory}
                  style={{ fontSize: 12, color: dark ? '#aaa' : '#999' }}>清除历史</Button>
              )}
              <Button type="text" icon={<SettingOutlined />}
                onClick={() => setShowApiSetup(true)} />
            </Space>
          </div>
        }
        open={showModal}
        onCancel={() => setShowModal(false)}
        footer={null}
        width={480}
        styles={{ body: { padding: 0, height: 500, display: 'flex', flexDirection: 'column' } }}
      >
        {showApiSetup && (
          <div style={{ padding: '16px 16px 0' }}>
            <Card size="small" title="⚙️ AI 服务未配置">
              <Text type="secondary" style={{ fontSize: 12, lineHeight: 1.8 }}>
                AI 对话记账由后端服务器调用 DeepSeek 实现。请在服务器项目根目录的{' '}
                <Text code>.env</Text> 文件中配置 <Text code>DEEPSEEK_API_KEY</Text> 并重启服务。
                <br />
                获取 Key：<a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noopener noreferrer">platform.deepseek.com/api_keys</a>
              </Text>
              <div style={{ marginTop: 8, textAlign: 'right' }}>
                <Space>
                  <Button onClick={() => setShowApiSetup(false)}>知道了</Button>
                  <Button type="primary" onClick={async () => { setShowApiSetup(false); await checkStatus(); }}>
                    重新检测
                  </Button>
                </Space>
              </div>
            </Card>
          </div>
        )}

        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
          {messages.length === 0 && !showApiSetup && (
            <div style={{ textAlign: 'center', color: dark ? '#aaa' : '#999', marginTop: 120 }}>
              <RobotOutlined style={{ fontSize: 48, marginBottom: 16 }} />
              <div>跟我说说你的消费或收入吧</div>
              <div style={{ fontSize: 12, marginTop: 8, lineHeight: 1.8 }}>
                记账："今天午饭花了35元"<br />
                收入："昨天发工资8000块"<br />
                预算："帮我把2000元预算分配到各分类"
              </div>
            </div>
          )}

          {messages.map((msg, i) => {
            if (msg.role === 'user') {
              return (
                <div key={i}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
                    <div style={{ background: primaryColor, color: '#fff', padding: '8px 14px', borderRadius: 16, maxWidth: '75%', wordBreak: 'break-all' }}>
                      {msg.content}
                    </div>
                  </div>
                  {/* 预算请求后显示快速问卷 — 在最后一条用户消息后 */}
                  {showSurvey && i === messages.length - 1 && (
                    <Card size="small" style={{ marginBottom: 12, background: dark ? '#1a2744' : '#f0f5ff', border: dark ? '1px solid #2d4a7a' : '1px solid #d6e4ff' }}
                      title={`📋 快速了解你的情况（总额 ¥${surveyBudget}）`}
                      extra={<Button type="primary" size="small" onClick={handleSubmitSurvey}
                        disabled={loading}>生成预算方案</Button>}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {/* 住房 */}
                        <div>
                          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>🏠 住房情况</Text>
                          <Space wrap size={4}>
                            {[
                              { label: '有房租/房贷', value: 'rent' },
                              { label: '没有', value: 'none' },
                            ].map((opt) => (
                              <Tag.CheckableTag
                                key={opt.value}
                                checked={housing === opt.value}
                                onChange={() => setHousing(housing === opt.value ? '' : opt.value)}
                                style={{ cursor: 'pointer', padding: '2px 12px', border: dark ? '1px solid #555' : '1px solid #d9d9d9', borderRadius: 16 }}
                              >
                                {opt.label}
                              </Tag.CheckableTag>
                            ))}
                          </Space>
                        </div>
                        {/* 交通方式 */}
                        <div>
                          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>🚗 通勤方式</Text>
                          <Space wrap size={4}>
                            {[
                              { label: '开车', value: 'drive' },
                              { label: '地铁/公交', value: 'transit' },
                              { label: '打车/网约车', value: 'taxi' },
                              { label: '骑车/步行', value: 'bike' },
                            ].map((opt) => (
                              <Tag.CheckableTag
                                key={opt.value}
                                checked={transport === opt.value}
                                onChange={() => { setTransport(transport === opt.value ? '' : opt.value); if (opt.value === 'bike') setTransportFee(''); }}
                                style={{ cursor: 'pointer', padding: '2px 12px', border: dark ? '1px solid #555' : '1px solid #d9d9d9', borderRadius: 16 }}
                              >
                                {opt.label}
                              </Tag.CheckableTag>
                            ))}
                          </Space>
                        </div>
                        {/* 交通费用 — 选了骑车/步行则隐藏 */}
                        {transport !== 'bike' && (
                        <div>
                          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>💰 每月交通费</Text>
                          <Space wrap size={4}>
                            {[
                              { label: '100 以内', value: 'low' },
                              { label: '100~300', value: 'mid' },
                              { label: '300~600', value: 'high' },
                              { label: '600 以上', value: 'veryHigh' },
                            ].map((opt) => (
                              <Tag.CheckableTag
                                key={opt.value}
                                checked={transportFee === opt.value}
                                onChange={() => setTransportFee(transportFee === opt.value ? '' : opt.value)}
                                style={{ cursor: 'pointer', padding: '2px 12px', border: dark ? '1px solid #555' : '1px solid #d9d9d9', borderRadius: 16 }}
                              >
                                {opt.label}
                              </Tag.CheckableTag>
                            ))}
                          </Space>
                        </div>
                        )}
                        {/* 餐饮习惯 */}
                        <div>
                          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>🍽️ 餐饮习惯</Text>
                          <Space wrap size={4}>
                            {[
                              { label: '自己做饭多', value: 'cook' },
                              { label: '外卖为主', value: 'takeout' },
                              { label: '经常聚餐', value: 'dining' },
                              { label: '各半', value: 'mixed' },
                            ].map((opt) => (
                              <Tag.CheckableTag
                                key={opt.value}
                                checked={foodHabit === opt.value}
                                onChange={() => setFoodHabit(foodHabit === opt.value ? '' : opt.value)}
                                style={{ cursor: 'pointer', padding: '2px 12px', border: dark ? '1px solid #555' : '1px solid #d9d9d9', borderRadius: 16 }}
                              >
                                {opt.label}
                              </Tag.CheckableTag>
                            ))}
                          </Space>
                        </div>
                      </div>
                    </Card>
                  )}
                </div>
              );
            }
            if (msg.role === 'system') {
              return (
                <div key={i} style={{ textAlign: 'center', marginBottom: 12 }}>
                  <Text type="secondary" style={{ fontSize: 13 }}>{msg.content}</Text>
                  {msg.retryable && (
                    <div style={{ marginTop: 6 }}>
                      <Button size="small" type="primary" ghost onClick={handleRetry} loading={loading}>
                        重试
                      </Button>
                    </div>
                  )}
                </div>
              );
            }
            if (msg.role === 'assistant') {
              // AI问卷卡片
              if (msg.survey) {
                return (
                  <div key={i} style={{ marginBottom: 12 }}>
                    <div style={{ background: dark ? '#2d3748' : '#f5f5f5', padding: '8px 14px', borderRadius: 12, maxWidth: '85%', display: 'inline-block', marginBottom: 8 }}>
                      <Text>{msg.survey.question}</Text>
                    </div>
                    {!msg.confirmed && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {msg.survey.options.map((opt) => (
                          <Tag.CheckableTag
                            key={opt.value}
                            checked={false}
                            onChange={() => handleSurveyClick(opt.value)}
                            style={{ cursor: 'pointer', padding: '4px 14px', border: dark ? '1px solid #555' : '1px solid #d9d9d9', borderRadius: 16, fontSize: 13 }}
                          >
                            {opt.label}
                          </Tag.CheckableTag>
                        ))}
                      </div>
                    )}
                    {msg.confirmed && (
                      <Text type="secondary" style={{ fontSize: 12 }}>✓ 已选择</Text>
                    )}
                  </div>
                );
              }
              // 纯文本回复（chat 类型）
              if (msg.content && !msg.parsed && !msg.budgetSuggestion) {
                return (
                  <div key={i} style={{ marginBottom: 12 }}>
                    <div style={{ background: dark ? '#2d3748' : '#f5f5f5', padding: '8px 14px', borderRadius: 12, maxWidth: '85%', display: 'inline-block' }}>
                      <Text>{msg.content}</Text>
                    </div>
                  </div>
                );
              }
              // 记账确认卡片
              if (msg.parsed) {
                return (
                  <div key={i} style={{ marginBottom: 12 }}>
                    <div style={{ background: dark ? '#2d3748' : '#f5f5f5', padding: '8px 14px', borderRadius: 12, maxWidth: '85%', display: 'inline-block' }}>
                      <Text>已识别到以下记账信息：</Text>
                    </div>
                    {renderParsedCard(msg.parsed, i, !!msg.confirmed)}
                  </div>
                );
              }
              // 预算分配卡片
              if (msg.budgetSuggestion) {
                return (
                  <div key={i} style={{ marginBottom: 12 }}>
                    <div style={{ background: dark ? '#2d3748' : '#f5f5f5', padding: '8px 14px', borderRadius: 12, maxWidth: '85%', display: 'inline-block' }}>
                      <Text>{msg.content || '预算分配方案'}</Text>
                    </div>
                    {renderBudgetCard(msg.budgetSuggestion, i, !!msg.confirmed)}
                  </div>
                );
              }
            }
            return null;
          })}

          {loading && (
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <Spin size="small" /> <Text type="secondary">AI 正在思考...</Text>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div style={{ borderTop: dark ? '1px solid #334155' : '1px solid #f0f0f0', padding: 12 }}>
          <Space.Compact style={{ width: '100%' }}>
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="说说你的消费、收入或预算需求..."
              disabled={loading}
              size="large"
            />
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={handleSend}
              loading={loading}
              size="large"
            />
          </Space.Compact>
        </div>
      </Modal>

      {/* 自定义分类输入弹窗 */}
      <Modal
        title={customState?.level === 'main' ? '➕ 添加自定义一级分类' : '➕ 添加自定义二级分类'}
        open={!!customState}
        onOk={handleAddCustom}
        onCancel={() => { setCustomState(null); setCustomName(''); }}
        okText="添加并记账"
        cancelText="取消"
        width={400}
      >
        <div style={{ marginBottom: 8 }}>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {customState?.level === 'main'
              ? `为这笔¥${customState?.amount.toFixed(2) ?? '0.00'}的账新建一个一级分类（会自动创建一个「通用」二级分类）`
              : `在「${customState?.categoryId ? getCategoryById(customState.categoryId)?.name : ''}」下新建一个二级分类`}
          </Text>
        </div>
        <Input
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          onPressEnter={handleAddCustom}
          placeholder="输入分类名称，例如：游泳"
          maxLength={12}
          autoFocus
        />
      </Modal>
    </>
  );
}
