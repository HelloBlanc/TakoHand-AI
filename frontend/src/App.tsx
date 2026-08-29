import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { Menu, ConfigProvider, theme as antdTheme } from 'antd';
import {
  HomeOutlined,
  PlusCircleOutlined,
  UnorderedListOutlined,
  PieChartOutlined,
  WalletOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import zhCN from 'antd/locale/zh_CN';
import Home from './pages/Home';
import AddRecord from './pages/AddRecord';
import RecordList from './pages/RecordList';
import Statistics from './pages/Statistics';
import Budget from './pages/Budget';
import Settings from './pages/Settings';
import AIChat from './components/AIChat';
import { DataProvider, useDataRefresh } from './store/DataContext';
import { getSettings } from './store/settings';
import { getCustomCategories } from './store/customCategories';
import { applyCustomCategories } from './data/categories';
import { themes, defaultTheme, type ThemeName } from './data/themes';
import type { UserProfile } from './types';

const menuItems = [
  { key: '/', icon: <HomeOutlined />, label: '首页' },
  { key: '/add', icon: <PlusCircleOutlined />, label: '记一笔' },
  { key: '/records', icon: <UnorderedListOutlined />, label: '账单列表' },
  { key: '/statistics', icon: <PieChartOutlined />, label: '统计图表' },
  { key: '/budget', icon: <WalletOutlined />, label: '预算管理' },
  { key: '/settings', icon: <SettingOutlined />, label: '个人设置' },
];

const isDarkTheme = (name: ThemeName) => name === 'dark' || name === 'halloween';

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { themeRefreshKey } = useDataRefresh();
  const [themeName, setThemeName] = useState<ThemeName>(defaultTheme);
  const [profile, setProfile] = useState<UserProfile>({ nickname: '', avatarEmoji: '🐼' });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getSettings().then((s) => {
      setThemeName(s.theme || defaultTheme);
      setProfile(s.profile || { nickname: '', avatarEmoji: '🐼' });
    });
  }, [themeRefreshKey]);

  // 启动时加载自定义分类并合并到分类列表，完成后才渲染页面
  useEffect(() => {
    (async () => {
      const customs = await getCustomCategories();
      applyCustomCategories(customs);
      setReady(true);
    })();
  }, []);

  const theme = themes[themeName] || themes[defaultTheme];
  const { tokens, layout: layoutColors } = theme;
  const dark = isDarkTheme(themeName);

  // 同步 body 背景色 + 暗色主题 class
  useEffect(() => {
    document.body.style.background = tokens.colorBgLayout;
    document.body.classList.toggle('dark-theme', dark);
  }, [tokens.colorBgLayout, dark]);

  const componentTokens: Record<string, unknown> = dark ? {
    Menu: {
      itemColor: tokens.colorText,
      itemHoverColor: tokens.colorText,
      itemSelectedColor: tokens.colorPrimary,
      itemHoverBg: 'rgba(255,255,255,0.06)',
      itemSelectedBg: 'rgba(255,255,255,0.08)',
      itemBg: 'transparent',
      subMenuItemBg: 'transparent',
    },
    Table: {
      headerBg: tokens.colorBgContainer,
      headerColor: tokens.colorText,
      rowHoverBg: 'rgba(255,255,255,0.04)',
      borderColor: tokens.colorBorder,
    },
    Input: {
      colorBgContainer: tokens.colorBgContainer,
      colorText: tokens.colorText,
      colorTextPlaceholder: tokens.colorTextSecondary,
    },
    InputNumber: {
      colorBgContainer: tokens.colorBgContainer,
      colorText: tokens.colorText,
      colorTextPlaceholder: tokens.colorTextSecondary,
      handleColor: tokens.colorTextSecondary,
    },
    Select: {
      colorBgContainer: tokens.colorBgElevated,
      colorText: tokens.colorText,
      colorTextPlaceholder: tokens.colorTextSecondary,
      optionSelectedBg: 'rgba(255,255,255,0.08)',
      optionSelectedColor: tokens.colorText,
    },
    DatePicker: {
      colorBgContainer: tokens.colorBgContainer,
      colorText: tokens.colorText,
    },
    Card: {
      colorBgContainer: tokens.colorBgContainer,
    },
    Tooltip: {
      colorBgSpotlight: tokens.colorBgElevated,
      colorTextLightSolid: tokens.colorText,
      colorBgDefault: tokens.colorBgElevated,
    },
  } : {};

  const displayName = profile.nickname || 'TakoHand';

  if (!ready) return null;

  return (
    <ConfigProvider locale={zhCN} theme={{
      algorithm: dark ? antdTheme.darkAlgorithm : undefined,
      token: {
        colorPrimary: tokens.colorPrimary,
        borderRadius: tokens.borderRadius,
        colorBgContainer: tokens.colorBgContainer,
        colorBgElevated: tokens.colorBgElevated,
        colorBgLayout: tokens.colorBgLayout,
        colorText: tokens.colorText,
        colorTextSecondary: tokens.colorTextSecondary,
        colorBorder: tokens.colorBorder,
        colorBorderSecondary: tokens.colorBorderSecondary,
        colorSuccess: tokens.colorSuccess,
        colorWarning: tokens.colorWarning,
        colorError: tokens.colorError,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
      },
      components: componentTokens as never,
    }}>
      <div style={{ height: '100%', background: tokens.colorBgLayout }}>
        {/* 固定侧边栏 — 脱离文档流，永不滚动 */}
        <div style={{
          position: 'fixed', top: 0, left: 0, bottom: 0,
          width: 220, zIndex: 100,
          background: layoutColors.siderBg,
          borderRight: `1px solid ${layoutColors.siderBorder}`,
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
        }}>
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            padding: '24px 16px 16px', gap: 10,
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: tokens.colorPrimary,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 30, flexShrink: 0,
              boxShadow: `0 2px 8px ${tokens.colorPrimary}40`,
            }}>
              {profile.avatarEmoji || '🐼'}
            </div>
            <span style={{
              fontWeight: 600, fontSize: 16, color: tokens.colorText,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              maxWidth: '100%',
            }}>
              {displayName}
            </span>
          </div>
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            items={menuItems}
            onClick={({ key }) => navigate(key)}
            style={{ background: 'transparent', borderInlineEnd: 'none', flex: 1 }}
          />
        </div>

        {/* 右侧内容区 — 独立滚动 */}
        <div style={{
          marginLeft: 220, height: '100%', overflowY: 'auto', overflowX: 'hidden',
          background: 'transparent',
        }}>
          <div style={{ padding: '16px 24px' }}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/add" element={<AddRecord />} />
              <Route path="/records" element={<RecordList />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route path="/budget" element={<Budget />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </div>
        </div>
        <AIChat />
      </div>
    </ConfigProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DataProvider>
        <AppLayout />
      </DataProvider>
    </BrowserRouter>
  );
}
