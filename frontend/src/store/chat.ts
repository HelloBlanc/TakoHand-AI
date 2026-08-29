import type { LLMResponse } from '../types';

export interface ChatStatus {
  keyConfigured: boolean;
  apiOnline: boolean | null;
}

export async function sendChatMessage(message: string): Promise<LLMResponse> {
  let res: Response;
  try {
    // 后端最坏耗时约 183s(60s×3 次请求+退避),nginx 超时 240s,这里取 200s
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(200_000),
    });
  } catch {
    throw new Error('无法连接服务器，请确认后端已启动');
  }

  if (!res.ok) {
    throw new Error(`服务器错误 (${res.status})`);
  }
  const data = (await res.json()) as LLMResponse;
  if (data.action === 'error') {
    throw new Error(data.content || 'AI 服务出错了');
  }
  return data;
}

export async function getChatStatus(): Promise<ChatStatus> {
  const res = await fetch('/api/chat/status');
  if (!res.ok) {
    throw new Error(`服务器错误 (${res.status})`);
  }
  const data = (await res.json()) as { key_configured: boolean; api_online: boolean | null };
  return {
    keyConfigured: data.key_configured,
    apiOnline: data.api_online ?? null,
  };
}
