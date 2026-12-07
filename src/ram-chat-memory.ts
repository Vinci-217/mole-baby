export type ChatMemoryKind = 'name' | 'like' | 'dislike' | 'story' | 'boundary';
export interface ChatMemory {
  kind: ChatMemoryKind;
  text: string;
  at?: number;
  important?: boolean;
  source?: string;
}
export interface ChatLine { role: 'ram' | 'player'; text: string; at?: number; recall?: false }
export interface ChatReminder { id:string; text:string; at:number; deliveredAt?:number }
export interface ChatJournal {
  version: 1;
  petId: number;
  lines: ChatLine[];
  memories: ChatMemory[];
  lastQuestionAt?: number;
  lastJoyAt?: number;
  reminders?: ChatReminder[];
  quiet: boolean;
}

export const CHAT_INPUT_LIMIT = 160;
export const CHAT_HISTORY_LIMIT = 60;
export const CHAT_IMPORTANT_LIMIT = 24;
export const CHAT_MEMORY_DAYS = 30;
const MEMORY_LIMIT = 24;
const MAX_AGE = CHAT_MEMORY_DAYS * 86_400_000;
const REMINDER_LIMIT=16;
export const CHAT_JOURNAL_CHANGED='ram-chat-journal-changed';
const kinds = new Set(['name', 'like', 'dislike', 'story', 'boundary']);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const time = (value: unknown, now: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? Math.min(value, now) : undefined;

export const chatKey = (petId: number) => `ramu-chat-v1:${petId}`;

export function chatText(value: string, limit = CHAT_INPUT_LIMIT): string {
  return Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\b(?:sk|ghp|gho|ghu)[_-][A-Za-z0-9_-]{12,}\b/g, '[已隐藏密钥]').trim()).slice(0, limit).join('');
}

export function emptyChat(petId: number): ChatJournal {
  return { version: 1, petId, lines: [], memories: [], quiet: false };
}

function retainLines(lines: ChatLine[], now: number) {
  return lines.filter(line => line.at === undefined || now - line.at < MAX_AGE).slice(-CHAT_HISTORY_LIMIT);
}

export function isImportantMemory(memory: ChatMemory) {
  // Every note in the original v1 journal had been explicitly confirmed.
  return memory.important !== false;
}

function retainMemories(memories: ChatMemory[], now: number) {
  const pinned = memories.filter(isImportantMemory).slice(-CHAT_IMPORTANT_LIMIT);
  const routine = memories.filter(item => !isImportantMemory(item) && item.at !== undefined && now - item.at < MAX_AGE).slice(-MEMORY_LIMIT);
  const surviving = new Set([...pinned, ...routine]);
  return memories.filter(item => surviving.has(item));
}

export function expireChat(journal: ChatJournal, now = Date.now()): ChatJournal {
  return { ...journal, lines: retainLines(journal.lines, now), memories: retainMemories(journal.memories, now),
    reminders: journal.reminders?.filter(entry=>entry.deliveredAt===undefined||now-entry.deliveredAt<MAX_AGE) };
}

export function parseChat(raw: string | null, petId: number, now = Date.now()): ChatJournal {
  const empty = emptyChat(petId);
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (!isRecord(value) || value.version !== 1 || value.petId !== petId) return empty;
    const lines = Array.isArray(value.lines) ? value.lines.slice(-CHAT_HISTORY_LIMIT).flatMap((line: unknown): ChatLine[] => {
      if (!isRecord(line) || (line.role !== 'ram' && line.role !== 'player') || typeof line.text !== 'string') return [];
      const text = chatText(line.text);
      return text ? [{ role: line.role, text, at: time(line.at, now), recall: line.recall === false ? false : undefined }] : [];
    }) : [];
    const memories = Array.isArray(value.memories) ? value.memories.flatMap((memory: unknown): ChatMemory[] => {
      if (!isRecord(memory) || !kinds.has(String(memory.kind)) || typeof memory.text !== 'string') return [];
      const kind = memory.kind as ChatMemoryKind, text = chatText(memory.text, kind === 'name' ? 16 : 80);
      return text ? [{ kind, text, at: time(memory.at, now), important: memory.important === false ? false : true,
        source: typeof memory.source === 'string' ? chatText(memory.source) : undefined }] : [];
    }) : [];
    const reminders=new Map<string,ChatReminder>();
    if(Array.isArray(value.reminders))for(const entry of value.reminders){
      if(!isRecord(entry)||typeof entry.id!=='string'||!/^[0-9a-z-]{1,60}$/.test(entry.id)||
        typeof entry.text!=='string'||typeof entry.at!=='number'||!Number.isSafeInteger(entry.at)||
        entry.at<=0||entry.at>now+366*86400000)continue;
      const text=chatText(entry.text,80);
      if(text)reminders.set(entry.id,{id:entry.id,text,at:entry.at,deliveredAt:time(entry.deliveredAt,now)});
    }
    return expireChat({ ...empty, lines, memories, lastQuestionAt: time(value.lastQuestionAt, now),
      lastJoyAt:time(value.lastJoyAt,now),reminders:[...reminders.values()].slice(-2*REMINDER_LIMIT),quiet:value.quiet===true }, now);
  } catch {
    return empty;
  }
}

export function readChatJournal(petId: number) {
  try { return parseChat(localStorage.getItem(chatKey(petId)), petId); }
  catch { return emptyChat(petId); }
}

export function saveChatJournal(journal:ChatJournal){
  try{localStorage.setItem(chatKey(journal.petId),JSON.stringify(journal));}
  catch{return false;}
  window.dispatchEvent(new CustomEvent(CHAT_JOURNAL_CHANGED,{detail:journal.petId}));
  return true;
}

export function addChatLines(journal: ChatJournal, ...lines: ChatLine[]): ChatJournal {
  return { ...journal, lines: retainLines([...journal.lines, ...lines], lines.at(-1)?.at ?? Date.now()) };
}

const normalized = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
export function mentionsChatTerm(text:string,term:string){
  const target=normalized(term);
  return Boolean(target)&&normalized(text).includes(target);
}

export function addChatReminder(journal:ChatJournal,text:string,at:number,now=Date.now()){
  const reminders=expireChat(journal,now).reminders??[];
  const pending=reminders.filter(entry=>!entry.deliveredAt);
  const existing=pending.find(entry=>entry.at===at&&normalized(entry.text)===normalized(text));
  if(existing)return {journal,reminder:existing};
  if(pending.length>=REMINDER_LIMIT)return null;
  const reminder={id:'chat-'+journal.petId.toString(36)+'-'+now.toString(36)+'-'+at.toString(36)+'-'+pending.length,
    text,at};
  return {journal:{...journal,reminders:[...reminders.filter(entry=>entry.deliveredAt).slice(-REMINDER_LIMIT),...pending,reminder]},reminder};
}

export function cancelChatReminder(journal:ChatJournal,id:string):ChatJournal{
  return {...journal,reminders:journal.reminders?.filter(entry=>entry.id!==id||entry.deliveredAt)};
}

export function dueChatReminders(journal:ChatJournal,now=Date.now()){
  const due=(journal.reminders??[]).filter(entry=>!entry.deliveredAt&&entry.at<=now);
  const next={...journal,reminders:journal.reminders?.map(entry=>due.includes(entry)?{...entry,deliveredAt:now}:entry)};
  return {due,journal:next};
}
const sameSubject = (a: ChatMemory, b: ChatMemory) => {
  if (a.kind === 'name' || b.kind === 'name') return a.kind === b.kind;
  if (normalized(a.text) !== normalized(b.text)) return false;
  return a.kind === b.kind || (['like', 'dislike'].includes(a.kind) && ['like', 'dislike'].includes(b.kind));
};

function matchingTurns(lines: ChatLine[], targets: string[]) {
  const terms = targets.map(normalized).filter(Boolean);
  const matched = new Set<number>();
  lines.forEach((line, i) => {
    if (!terms.some(target => normalized(line.text).includes(target))) return;
    matched.add(i);
    if (line.role === 'player' && lines[i + 1]?.role === 'ram') matched.add(i + 1);
    if (line.role === 'ram' && lines[i - 1]?.role === 'player') matched.add(i - 1);
  });
  return matched;
}

export function rememberChatFact(journal: ChatJournal, memory: ChatMemory, now = Date.now()): ChatJournal {
  const state = expireChat(journal, now);
  const replaced = state.memories.filter(item => sameSubject(item, memory));
  const keep = state.memories.filter(item => !replaced.includes(item));
  const important = isImportantMemory(memory) || replaced.some(isImportantMemory);
  if (important && keep.filter(isImportantMemory).length >= CHAT_IMPORTANT_LIMIT) return state;
  const updates = replaced.filter(item => item.kind !== memory.kind || normalized(item.text) !== normalized(memory.text));
  const targets = updates.flatMap(item => item.kind === 'name' ? [item.text, item.source ?? ''] : [item.source ?? item.text]);
  const stale = matchingTurns(state.lines, targets);
  return retainNote({
    ...state,
    lines: state.lines.map((line, i) => stale.has(i) ? { ...line, recall: false } : line),
    memories: keep,
  }, { ...memory, important, at: memory.at ?? now }, now);
}

function retainNote(journal: ChatJournal, note: ChatMemory, now: number): ChatJournal {
  return { ...journal, memories: retainMemories([...journal.memories, note], now) };
}

export function setMemoryImportance(journal: ChatJournal, memory: ChatMemory, important: boolean, now = Date.now()) {
  const state = expireChat(journal, now);
  const current = state.memories.find(item => item.kind === memory.kind && item.text === memory.text);
  if (!current || isImportantMemory(current) === important) return state;
  if (important && state.memories.filter(isImportantMemory).length >= CHAT_IMPORTANT_LIMIT) return null;
  return retainNote({ ...state, memories: state.memories.filter(item => item !== current) }, { ...current, important, at: current.at ?? now }, now);
}

export function chatForgetTarget(text: string) {
  const target = /^(?:(?:请你?|帮我)\s*(?:忘掉|忘了|忘记)|忘掉|别再记得)\s*[：:“「"‘『]?(.+?)\s*[”」"’』。！!]*$/u.exec(text.trim())?.[1];
  return target && !/[？?]/u.test(target) && normalized(target) ? target : undefined;
}

export function forgetChatTerm(journal: ChatJournal, target: string): ChatJournal {
  const term = normalized(target);
  if (!term) return journal;
  const removed = journal.memories.filter(item => [item.text, item.source].some(value => value && normalized(value).includes(term)));
  const matched = matchingTurns(journal.lines, [target, ...removed.flatMap(item => [item.text, item.source ?? ''])]);
  return { ...journal, memories: journal.memories.filter(item => !removed.includes(item)),
    reminders:journal.reminders?.filter(entry=>!mentionsChatTerm(entry.text,target)),
    lines: journal.lines.filter((_, i) => !matched.has(i)) };
}

export function forgetChatFact(journal: ChatJournal, memory: ChatMemory): ChatJournal {
  return forgetChatTerm(journal, memory.text);
}

function suitableQuote(text: string) {
  return !/[？?]|已隐藏密钥|api[ _-]?key|token|密钥|密码|口令|验证码|私钥|身份证号/iu.test(text);
}

const speculative = /(?:^|[。！；，,]\s*)(?:如果|假如|比如|假设|万一|要是|我(?:今天|昨天|刚刚|刚才)?(?:想|希望|打算|可能|要不要|是不是))/u;

function noteFromMessage(text: string): ChatMemory | undefined {
  const important = /^(?:(?:请|帮我|请你)\s*)?记住(?:我说的)?[：:,，\s]*/u.test(text)
    || /[，,。]\s*(?:请)?记住(?:这个称呼|这个名字|这件事)?[。！!]*$/u.test(text);
  const value = text.replace(/^(?:(?:请|帮我|请你)\s*)?记住(?:我说的)?[：:,，\s]*/u, '').trim();
  if (!value || !suitableQuote(value) || (!important && speculative.test(value))) return;
  const name = /^(?:我叫|我的名字是|(?:你可以|请|以后|就)?叫我)\s*[“「"‘『]?([\p{L}\p{N}·_-]{1,16})[”」"’』。！!.]*(?:[，,]\s*(?:请)?记住(?:这个称呼|这个名字)?[。！!]*)?$/iu.exec(value)?.[1];
  if (name) return { kind: 'name', text: name, important: true };
  const preference = /^我(?:现在|以后)?(不喜欢|喜欢)([^。！；，,\n]{1,60}?)(?:了)?[。！!]*$/u.exec(value);
  if (preference) return { kind: preference[1] === '喜欢' ? 'like' : 'dislike', text: preference[2].trim(), important };
  const boundary = /^(?:请|以后|拜托)?(?:不要|别)(?:再)?(?:主动|总|一直|问|提|在我)/u.test(value);
  if (boundary) return { kind: 'boundary', text: chatText(value, 80), important };
  if (important || /^(?:我(?:今天|昨天|前天|刚刚|刚才)|(?:今天|昨天|前天|刚刚|刚才)我|我(?:养了|家有|家里的|周末去了))/u.test(value)) {
    return { kind: 'story', text: chatText(value, 80), important };
  }
}

export function recordChatMessage(journal: ChatJournal, value: string, now = Date.now()) {
  const text = chatText(value);
  const state = expireChat(journal, now);
  if (!text) return { journal: state, at: undefined, importantFull: false };
  const last = state.lines.at(-1);
  if (last?.role === 'player' && last.text === text && last.recall !== false) {
    return { journal: state, at: last.at, importantFull: false };
  }
  const note = noteFromMessage(text);
  const noted = note ? rememberChatFact(state, { ...note, at: now, source: text }, now) : state;
  return {
    journal: addChatLines(noted, { role: 'player', text, at: now }),
    at: now,
    importantFull: Boolean(note && isImportantMemory(note) && !noted.memories.some(item => sameSubject(item, note))),
  };
}

export function groundedStory(quote: unknown, playerText: string): ChatMemory | undefined {
  if (typeof quote !== 'string' || !suitableQuote(playerText) || speculative.test(playerText) || noteFromMessage(playerText)) return;
  const text = chatText(quote, 80);
  if (Array.from(text).length < 6 || !playerText.includes(text) ||
      !/^(?:我(?!们?想|该|能|会不会|可以吗|也许)|今天|昨天|前天|刚刚|刚才)/u.test(text)) return;
  return { kind: 'story', text, source: playerText, important: false };
}

function topics(text: string) {
  const terms = text.normalize('NFKC').toLowerCase().match(/[\p{Script=Han}]+|[a-z0-9]{2,}/gu) ?? [];
  const words = new Set<string>();
  for (const term of terms) {
    if (/^[a-z0-9]+$/.test(term)) { words.add(term); continue; }
    const chars = Array.from(term);
    for (let i = 1; i < chars.length; i++) words.add(chars[i - 1] + chars[i]);
  }
  for (const common of ['我们', '一起', '还记', '记得', '什么', '以前', '关于', '你好', '拉姆', '小屋',
    '可以', '我说', '之前', '过的', '今天', '昨天', '刚才', '说过', '喜欢']) words.delete(common);
  return words;
}

export function relatedChatItems<T>(items: T[], text: string, describe: (item: T) => string, limit: number) {
  if (!text) return [];
  const lookup = topics(text);
  return items.map((item, index) => ({
    item, index, score: [...topics(describe(item))].filter(term => lookup.has(term)).length,
  })).filter(entry => entry.score > 0).sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, limit).map(entry => entry.item);
}

export function chatDiaryMoments(journal: ChatJournal, now = Date.now()) {
  return expireChat(journal, now).memories.flatMap(note => {
    if (note.kind !== 'story' || note.at === undefined) return [];
    return [{ at: note.at, text: `你说过「${note.text}」` }];
  });
}

export function chatPrefersQuiet(journal: ChatJournal) {
  return expireChat(journal).memories.some(note => note.kind === 'boundary' &&
    /(?:别|不要).*(?:主动聊天|主动说话|主动问候|打扰)/u.test(note.text));
}

export function chatBackup(raw: string | null, petId: number): string | undefined {
  if (raw === null) return;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1 || value.petId !== petId) return;
    const journal = parseChat(raw, petId);
    return JSON.stringify({ ...journal, lines: [], memories: journal.memories.map(note => ({
      kind: note.kind, text: note.text, at: note.at, important: note.important,
    })) });
  } catch {
    return;
  }
}
