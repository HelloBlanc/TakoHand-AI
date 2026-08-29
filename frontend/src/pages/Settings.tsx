import { useEffect, useState } from 'react';
import { Card, Typography, Input, Button, message, Row, Col } from 'antd';
import { UserOutlined, CheckCircleFilled, SkinOutlined } from '@ant-design/icons';
import { themes, type ThemeName } from '../data/themes';
import { getSettings, saveTheme, saveProfile } from '../store/settings';
import { useDataRefresh } from '../store/DataContext';
import type { AppSettings } from '../types';

const { Title, Text } = Typography;

const AVATAR_EMOJIS = ['🐼', '🐱', '🐶', '🐰', '🐻', '🐨', '🦊', '🐸', '🐵', '🐮', '🐷', '🐭', '🐹', '🐔', '🐧', '🦄', '🐙', '🐳', '🦋', '🐞', '🌟', '🔥', '💎', '🎈', '🍀', '🌸', '🍕', '🎸', '🚀', '⚽'];

export default function Settings() {
  const { triggerThemeRefresh } = useDataRefresh();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🐼');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSettings().then((s) => {
      setSettings(s);
      setNickname(s.profile.nickname);
      setAvatarEmoji(s.profile.avatarEmoji || '🐼');
    });
  }, []);

  async function handleSaveProfile() {
    setSaving(true);
    await saveProfile({ nickname, avatarEmoji });
    triggerThemeRefresh();
    setSaving(false);
    message.success('个人资料已保存');
  }

  async function handleThemeChange(themeName: ThemeName) {
    await saveTheme(themeName);
    setSettings((prev) => prev ? { ...prev, theme: themeName } : prev);
    triggerThemeRefresh();
    message.success(`已切换到 ${themes[themeName].label} 主题`);
  }

  if (!settings) return null;

  const currentTheme = themes[settings.theme] || themes.cream;
  const dark = settings.theme === 'dark' || settings.theme === 'halloween';

  return (
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      <Title level={3} style={{ marginBottom: 24 }}>⚙️ 个人设置</Title>

      {/* 个人资料 */}
      <Card style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <UserOutlined style={{ fontSize: 18, color: currentTheme.tokens.colorPrimary }} />
          <Title level={5} style={{ margin: 0 }}>个人资料</Title>
        </div>

        <div style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>选择头像</Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {AVATAR_EMOJIS.map((emoji) => (
              <span
                key={emoji}
                onClick={() => setAvatarEmoji(emoji)}
                style={{
                  fontSize: 28,
                  cursor: 'pointer',
                  padding: 4,
                  borderRadius: 8,
                  border: avatarEmoji === emoji ? `2px solid ${currentTheme.tokens.colorPrimary}` : '2px solid transparent',
                  background: avatarEmoji === emoji ? 'rgba(56,178,172,0.08)' : 'transparent',
                  transition: 'all 0.2s',
                }}
              >
                {emoji}
              </span>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>昵称</Text>
          <Input
            placeholder="给自己取个名字吧"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={12}
            style={{ maxWidth: 300 }}
            suffix={<span style={{ color: dark ? '#aaa' : '#8B7E74', fontSize: 12 }}>{nickname.length}/12</span>}
          />
        </div>

        <Button type="primary" onClick={handleSaveProfile} loading={saving}>
          保存资料
        </Button>
      </Card>

      {/* 主题选择 */}
      <Card style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <SkinOutlined style={{ fontSize: 18, color: currentTheme.tokens.colorPrimary }} />
          <Title level={5} style={{ margin: 0 }}>主题风格</Title>
        </div>

        <Row gutter={[12, 12]}>
          {Object.entries(themes).map(([key, theme]) => {
            const t = theme.tokens;
            const isActive = settings.theme === key;
            return (
              <Col xs={24} sm={12} key={key}>
                <div
                  onClick={() => handleThemeChange(key as ThemeName)}
                  style={{
                    cursor: 'pointer',
                    padding: 16,
                    borderRadius: 12,
                    border: isActive ? `2px solid ${currentTheme.tokens.colorPrimary}` : `1px solid ${dark ? '#555' : '#EDE4DB'}`,
                    background: isActive ? 'rgba(56,178,172,0.08)' : dark ? '#2d2d30' : '#fff',
                    transition: 'all 0.2s',
                    position: 'relative',
                  }}
                >
                  {isActive && (
                    <CheckCircleFilled style={{
                      position: 'absolute', top: 8, right: 8, fontSize: 20,
                      color: currentTheme.tokens.colorPrimary,
                    }} />
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <span style={{ fontSize: 32 }}>{theme.icon}</span>
                    <div>
                      <Text strong style={{ fontSize: 16 }}>{theme.label}</Text>
                      <Text style={{ display: 'block', fontSize: 12, color: dark ? '#CBD5E1' : undefined }}>
                        {theme.description}
                      </Text>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <div style={{ width: 20, height: 20, borderRadius: '50%', background: t.colorPrimary }} title="主色调" />
                    <div style={{ width: 20, height: 20, borderRadius: '50%', background: t.colorBgLayout, border: '1px solid #ddd' }} title="背景色" />
                    <div style={{ width: 20, height: 20, borderRadius: '50%', background: t.colorText }} title="文字色" />
                    <div style={{ width: 20, height: 20, borderRadius: '50%', background: t.colorBorder }} title="边框色" />
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      </Card>
    </div>
  );
}
