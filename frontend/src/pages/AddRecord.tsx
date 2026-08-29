import { useState } from 'react';
import { Card, Form, Select, InputNumber, DatePicker, Input, Button, message, Modal, Space, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { addTransaction } from '../store/db';
import { expenseCategories, incomeCategories, applyCustomCategories } from '../data/categories';
import { addCustomCategory, getCustomCategories } from '../store/customCategories';
import type { Transaction } from '../types';
import dayjs from 'dayjs';
import { useDataRefresh } from '../store/DataContext';

const { Text } = Typography;

export default function AddRecord() {
  const [form] = Form.useForm();
  const { triggerRefresh } = useDataRefresh();
  const [recordType, setRecordType] = useState<'expense' | 'income'>('expense');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [customModal, setCustomModal] = useState<'main' | 'sub' | null>(null);
  const [customName, setCustomName] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const categories = recordType === 'expense' ? expenseCategories : incomeCategories;
  const subcategories = categories.find((c) => c.id === selectedCategory)?.subcategories ?? [];

  async function onFinish(values: Record<string, unknown>) {
    const t: Transaction = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      type: recordType,
      amount: values.amount as number,
      categoryId: values.categoryId as string,
      subcategoryId: values.subcategoryId as string,
      date: (values.date as dayjs.Dayjs).format('YYYY-MM-DD'),
      note: (values.note as string) || '',
      createdAt: new Date().toISOString(),
    };
    await addTransaction(t);
    message.success('记录成功！');
    triggerRefresh();
    form.resetFields();
    setSelectedCategory(null);
  }

  async function handleAddCustom() {
    const name = customName.trim();
    if (!name) {
      message.warning('请输入分类名称');
      return;
    }
    setSavingCustom(true);
    try {
      if (customModal === 'main') {
        const main = await addCustomCategory({ type: recordType, name });
        const sub = await addCustomCategory({ type: recordType, name: '通用', parentId: main.id });
        applyCustomCategories(await getCustomCategories());
        setSelectedCategory(main.id);
        form.setFieldsValue({ categoryId: main.id, subcategoryId: sub.id });
      } else if (customModal === 'sub' && selectedCategory) {
        const sub = await addCustomCategory({ type: recordType, name, parentId: selectedCategory });
        applyCustomCategories(await getCustomCategories());
        form.setFieldsValue({ subcategoryId: sub.id });
      }
      setCustomModal(null);
      setCustomName('');
      message.success(`已添加分类「${name}」`);
    } finally {
      setSavingCustom(false);
    }
  }

  return (
    <Card title="✏️ 记一笔" style={{ maxWidth: 600, margin: '0 auto' }}>
      <Form form={form} layout="vertical" onFinish={onFinish}
        initialValues={{ date: dayjs(), type: 'expense' }}>
        <Form.Item label="类型">
          <Select value={recordType} onChange={(v) => { setRecordType(v); setSelectedCategory(null); form.setFieldsValue({ categoryId: undefined, subcategoryId: undefined }); }}
            options={[
              { label: '💰 支出', value: 'expense' },
              { label: '💵 收入', value: 'income' },
            ]} />
        </Form.Item>

        <Form.Item label="金额 (¥)" name="amount" rules={[{ required: true, message: '请输入金额' }]}>
          <InputNumber style={{ width: '100%' }} min={0.01} precision={2} placeholder="0.00" size="large" />
        </Form.Item>

        <Form.Item label="分类" name="categoryId" rules={[{ required: true, message: '请选择分类' }]}>
          <Space.Compact style={{ width: '100%' }}>
            <Select
              style={{ width: '100%' }}
              placeholder="选择一级分类"
              onChange={(v) => { setSelectedCategory(v); form.setFieldsValue({ subcategoryId: undefined }); }}
              options={categories.map((c) => ({ label: `${c.icon} ${c.name}`, value: c.id }))}
            />
            <Button icon={<PlusOutlined />} title="添加自定义一级分类"
              onClick={() => { setCustomModal('main'); setCustomName(''); }} />
          </Space.Compact>
        </Form.Item>

        <Form.Item label="子分类" name="subcategoryId" rules={[{ required: true, message: '请选择子分类' }]}>
          <Space.Compact style={{ width: '100%' }}>
            <Select
              style={{ width: '100%' }}
              placeholder="选择二级分类"
              disabled={!selectedCategory}
              options={subcategories.map((s) => ({ label: s.name, value: s.id }))}
            />
            <Button icon={<PlusOutlined />} title="添加自定义二级分类"
              disabled={!selectedCategory}
              onClick={() => { setCustomModal('sub'); setCustomName(''); }} />
          </Space.Compact>
        </Form.Item>

        <Form.Item label="日期" name="date" rules={[{ required: true }]}>
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>

        <Form.Item label="备注" name="note">
          <Input.TextArea placeholder="可选备注..." rows={2} />
        </Form.Item>

        <Form.Item>
          <Button type="primary" htmlType="submit" size="large" block>保存记录</Button>
        </Form.Item>
      </Form>

      <Modal
        title={customModal === 'main' ? '➕ 添加自定义一级分类' : '➕ 添加自定义二级分类'}
        open={!!customModal}
        onOk={handleAddCustom}
        onCancel={() => { setCustomModal(null); setCustomName(''); }}
        okText="添加"
        cancelText="取消"
        confirmLoading={savingCustom}
        width={400}
      >
        <div style={{ marginBottom: 8 }}>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {customModal === 'main'
              ? '新建一个一级分类（会自动创建一个「通用」二级分类）'
              : '在当前一级分类下新建一个二级分类'}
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
    </Card>
  );
}
