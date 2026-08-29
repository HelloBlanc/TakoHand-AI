import type { AppSettings, UserProfile } from '../types';
import type { ThemeName } from '../data/themes';

const API = '/api';

const defaultSettings: AppSettings = {
  theme: 'cream',
  profile: { nickname: '', avatarEmoji: '🐼' },
};

export async function getSettings(): Promise<AppSettings> {
  const res = await fetch(`${API}/settings`);
  const saved = (await res.json()) as Partial<AppSettings>;
  if (!saved || Object.keys(saved).length === 0) {
    return { ...defaultSettings, profile: { ...defaultSettings.profile } };
  }
  return {
    ...defaultSettings,
    ...saved,
    profile: { ...defaultSettings.profile, ...(saved.profile || {}) },
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await fetch(`${API}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
}

export async function saveTheme(theme: ThemeName): Promise<void> {
  const settings = await getSettings();
  settings.theme = theme;
  await saveSettings(settings);
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  const settings = await getSettings();
  settings.profile = profile;
  await saveSettings(settings);
}

export async function getPassword(): Promise<string> {
  const settings = await getSettings();
  return settings.password || '';
}

export async function savePassword(password: string): Promise<void> {
  const settings = await getSettings();
  settings.password = password;
  await saveSettings(settings);
}

// ====== AI 对话历史 ======

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getChatHistory(): Promise<any[]> {
  const res = await fetch(`${API}/chat-history`);
  return (await res.json()) as any[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function saveChatHistory(messages: any[]): Promise<void> {
  await fetch(`${API}/chat-history`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
}

export async function clearChatHistory(): Promise<void> {
  await fetch(`${API}/chat-history`, { method: 'DELETE' });
}
