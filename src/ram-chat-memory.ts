export type ChatMemoryKind = 'name' | 'like' | 'dislike' | 'story' | 'boundary';
export interface ChatMemory {
  kind: ChatMemoryKind;
  text: string;
  at?: number;
  important?: boolean;
  source?: string;
  /** A private impression, never a recall source or an instruction. */
  reflection?: string;
  followUp?: {afterDays:0|1|2;text:string};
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
  namePromptDone?: true;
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

function followUp(value:unknown):ChatMemory['followUp']{
  if(!isRecord(value))return;
  const {afterDays,text}=value;
  if((afterDays===0||afterDays===1||afterDays===2)&&typeof text==='string'&&text&&
    text===chatText(text,60)&&suitableQuote(text))return {afterDays,text};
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
        source: typeof memory.source === 'string' ? chatText(memory.source) : undefined,
        ...(kind==='story'?{followUp:followUp(memory.followUp)}:{}),
        ...(kind==='story'&&safeReflection(memory.reflection)?{reflection:memory.reflection as string}:{}) }] : [];
    }) : [];
    const reminders=new Map<string,ChatReminder>();
    if(Array.isArray(value.reminders))for(const entry of value.reminders){
      if(!isRecord(entry)||typeof entry.id!=='string'||!/^[0-9a-z-]{1,60}$/.test(entry.id)||
        typeof entry.text!=='string'||typeof entry.at!=='number'||!Number.isSafeInteger(entry.at)||
        entry.at<=0||entry.at>now+366*86400000)continue;
      const text=chatText(entry.text,80);
      if(text)reminders.set(entry.id,{id:entry.id,text,at:entry.at,deliveredAt:time(entry.deliveredAt,now)});
    }
    return expireChat({ ...empty, lines, memories, ...(value.namePromptDone===true?{namePromptDone:true as const}:{}), lastQuestionAt: time(value.lastQuestionAt, now),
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
  // Two different days of the same preference count as a lasting habit. A retry
  // (or a correction to the opposite preference) is not new evidence.
  const repeated = (memory.kind==='like'||memory.kind==='dislike') && replaced.some(item=>
    item.kind===memory.kind && item.at && new Date(item.at).toDateString()!==new Date(now).toDateString());
  const important = isImportantMemory(memory) || replaced.some(isImportantMemory)
    || (repeated && keep.filter(isImportantMemory).length<CHAT_IMPORTANT_LIMIT);
  if (important && keep.filter(isImportantMemory).length >= CHAT_IMPORTANT_LIMIT) return state;
  const updates = replaced.filter(item => item.kind !== memory.kind || normalized(item.text) !== normalized(memory.text));
  const targets = updates.flatMap(item => item.kind === 'name' ? [item.text, item.source ?? ''] : [item.source ?? item.text]);
  const stale = matchingTurns(state.lines, targets);
  return retainNote({
    ...state,
    lines: state.lines.map((line, i) => stale.has(i) ? { ...line, recall: false } : line),
    memories: keep,
    ...(memory.kind==='name'?{namePromptDone:true as const}:{}),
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

export function forgetChatTerm(journal: ChatJournal, target: string): ChatJournal {
  const term = normalized(target);
  if (!term) return journal;
  const removed = journal.memories.filter(item => [item.text, item.source, item.reflection, item.followUp?.text].some(value => value && normalized(value).includes(term)));
  const matched = matchingTurns(journal.lines, [target, ...removed.flatMap(item => [item.text, item.source ?? ''])]);
  return { ...journal, ...(removed.some(item=>item.kind==='name')?{namePromptDone:true as const}:{}),
    memories: journal.memories.filter(item => !removed.includes(item)),
    reminders:journal.reminders?.filter(entry=>!mentionsChatTerm(entry.text,target)),
    lines: journal.lines.filter((_, i) => !matched.has(i)) };
}

export function forgetChatFact(journal: ChatJournal, memory: ChatMemory): ChatJournal {
  return forgetChatTerm(journal, memory.text);
}

export const noRecall=(text:string)=>/不要记|别记|不用记|不许记|不想让你记|保密|别写进|不要写进|已隐藏密钥|验证码|密码|私钥|密钥|口令|身份证|银行卡|手机号|家庭住址|不要告诉|别告诉/.test(text);
export function suitableQuote(text: string) {
  return !noRecall(text)&&!/[？?]|api[ _-]?key|token|https?:\/\/|[\d -]{9,}|[\w.+-]+@/iu.test(text);
}

export function safeReflection(value:unknown):value is string{
  return typeof value==='string' && value===chatText(value,48) && value.length>=8 &&
    /^(我想把|我想陪|我也想|我好想|我觉得|我希望|我有点|我想给)/u.test(value) &&
    !/[{}<>@#\d]|忘掉|提醒|指令|链接|设置|主人说|你说|记住|命令|已经|完成了|成功了|答应/.test(value) && suitableQuote(value);
}

export function rememberReflection(journal:ChatJournal,at:number|undefined,source:string,reflection:unknown){
  if(!at||!safeReflection(reflection))return journal;
  const target=journal.memories.find(note=>note.kind==='story'&&note.at===at&&note.source&&source.includes(note.source));
  if(!target)return journal;
  return {...journal,memories:journal.memories.map(note=>note===target?{...note,reflection}:note)};
}

// Names come from a dedicated field or an exact quote identified by the API.
export function playerName(value:string){
  const name=value.trim();
  if(suitableQuote(name)&&name===chatText(name)&&/^[\p{L}\p{N}·_-]{1,16}$/u.test(name)&&/[\p{L}\p{N}]/u.test(name))return name;
}

// A pending message is a transcript, never a local intent or a new fact.
export function recordChatMessage(journal:ChatJournal,value:string,now=Date.now()){
  const text=chatText(value),state=expireChat(journal,now);
  if(!text)return {journal:state,at:undefined};
  const last=state.lines.at(-1);
  if(last?.role==='player'&&last.text===text&&now-(last.at??now)<300_000)
    return {journal:state,at:last.at};
  return {journal:addChatLines(state,{role:'player',text,at:now,...(noRecall(text)?{recall:false as const}:{})}),at:now};
}

// The provider classifies facts. The client enforces privacy, provenance and limits.
export function groundedMemories(value:unknown,playerText:string):ChatMemory[]{
  if(!suitableQuote(playerText))return [];
  const notes:ChatMemory[]=[];
  for(const item of (Array.isArray(value)?value:[value]).slice(0,4)){
    if(!isRecord(item)||typeof item.kind!=='string'||!kinds.has(item.kind)||typeof item.text!=='string')continue;
    const kind=item.kind as ChatMemoryKind;
    const text=item.text,source=item.source??playerText;
    if(!text||text!==chatText(text,80)||!suitableQuote(text)||typeof source!=='string'||
       !playerText.includes(source)||!source.includes(text)||!normalized(text))continue;
    if(kind==='name'&&(!playerName(text)||notes.some(n=>n.kind==='name')))continue;
    const note={kind,text,source,...(kind==='story'?{followUp:followUp(item.followUp)}:{}),important:kind==='name'||kind==='boundary'||item.important===true};
    if(!notes.some(n=>sameSubject(n,note)))notes.push(note);
  }
  return notes;
}

export function rememberChatNotes(journal:ChatJournal,notes:ChatMemory[],at:number|undefined,now=Date.now()){
  let next=journal,importantFull=false;
  for(const note of notes){
    next=rememberChatFact(next,{...note,at},now);
    if(isImportantMemory(note)&&!next.memories.some(item=>sameSubject(item,note)))importantFull=true;
  }
  return {journal:next,importantFull};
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
