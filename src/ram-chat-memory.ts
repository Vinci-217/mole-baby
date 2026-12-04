export type ChatMemoryKind = 'name' | 'like' | 'dislike' | 'story';
export interface ChatMemory { kind: ChatMemoryKind; text: string }
export interface ChatLine { role: 'ram' | 'player'; text: string }
export interface ChatJournal {
  version: 1;
  petId: number;
  lines: ChatLine[];
  memories: ChatMemory[];
  lastQuestionAt?: number;
  quiet: boolean;
}

export const CHAT_INPUT_LIMIT = 160;
const HISTORY_LIMIT = 30;
const MEMORY_LIMIT = 16;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export const chatKey = (petId: number) => `ramu-chat-v1:${petId}`;

export function chatText(value: string, limit = CHAT_INPUT_LIMIT): string {
  return Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\b(?:sk|ghp|gho|ghu)[_-][A-Za-z0-9_-]{12,}\b/g, '[已隐藏密钥]').trim()).slice(0, limit).join('');
}

export function emptyChat(petId: number): ChatJournal {
  return { version: 1, petId, lines: [], memories: [], quiet: false };
}

export function parseChat(raw: string | null, petId: number): ChatJournal {
  const empty = emptyChat(petId);
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (!isRecord(value) || value.version !== 1 || value.petId !== petId) return empty;
    const lines = Array.isArray(value.lines) ? value.lines.slice(-HISTORY_LIMIT).flatMap((line: unknown): ChatLine[] => {
      if (!isRecord(line) || (line.role !== 'ram' && line.role !== 'player') || typeof line.text !== 'string') return [];
      const text = chatText(line.text);
      return text ? [{ role: line.role, text }] : [];
    }) : [];
    const memories = Array.isArray(value.memories) ? value.memories.slice(-MEMORY_LIMIT).flatMap((memory: unknown): ChatMemory[] => {
      if (!isRecord(memory) || typeof memory.text !== 'string') return [];
      const { kind } = memory;
      if (kind !== 'name' && kind !== 'like' && kind !== 'dislike' && kind !== 'story') return [];
      const text = chatText(memory.text, kind === 'name' ? 16 : 80);
      return text ? [{ kind, text }] : [];
    }) : [];
    const lastQuestionAt = typeof value.lastQuestionAt === 'number' && Number.isFinite(value.lastQuestionAt) && value.lastQuestionAt >= 0
      ? Math.min(value.lastQuestionAt, Date.now()) : undefined;
    return { ...empty, lines, memories, lastQuestionAt, quiet: value.quiet === true };
  } catch {
    return empty;
  }
}

export function addChatLines(journal: ChatJournal, ...lines: ChatLine[]): ChatJournal {
  return { ...journal, lines: [...journal.lines, ...lines].slice(-HISTORY_LIMIT) };
}

export function rememberChatFact(journal: ChatJournal, memory: ChatMemory): ChatJournal {
  const memories = journal.memories.filter(item =>
    memory.kind === 'name' ? item.kind !== 'name' : item.kind === 'name' || item.text !== memory.text);
  return { ...journal, memories: [...memories, memory].slice(-MEMORY_LIMIT) };
}

export function forgetChatFact(journal: ChatJournal, memory: ChatMemory): ChatJournal {
  return { ...journal, memories: journal.memories.filter(item => item !== memory),
    lines: journal.lines.filter(line => !line.text.includes(memory.text)) };
}

export function chatBackup(raw: string | null, petId: number): string | undefined {
  if (raw === null) return;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1 || value.petId !== petId) return;
    return JSON.stringify({ ...parseChat(raw, petId), lines: [] });
  } catch {
    return;
  }
}
