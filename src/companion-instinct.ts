import { ITEMS } from './catalog';
import type { CompanionEvent, CompanionMemory } from './companion-memory';

export const HABIT_DAYS = 7;
export interface HabitActivity { id: string; name: string; count: number; lastAt: number }
export interface HabitItem extends HabitActivity { image: string }
export interface PetHabits { days: number; food: HabitItem | null; drink: HabitItem | null; play: HabitActivity | null }
const GAME_NAMES = ['拉姆接果子', '口袋翻翻乐', '拉姆拍拍乐', '节奏拍拍乐', '草地采果', '小屋拼拼乐', '小屋寻宝'];

function top<T extends HabitActivity>(entries: Map<string, T>): T | null {
  return [...entries.values()].sort((a, b) => b.count - a.count || b.lastAt - a.lastAt || a.id.localeCompare(b.id))[0] ?? null;
}
function increment<T extends HabitActivity>(entries: Map<string, T>, entry: T) {
  const previous = entries.get(entry.id);
  entries.set(entry.id, { ...entry, count: (previous?.count ?? 0) + 1, lastAt: Math.max(previous?.lastAt ?? 0, entry.lastAt) });
}
function careItem(event: CompanionEvent) {
  if (event.kind !== 'feed' && event.kind !== 'drink') return null;
  const a=event.activity;
  if(a?.type==='item')return ITEMS.find(item=>item.id===a.itemId&&item.category===(event.kind==='feed'?'food':'drink'))??null;
  // These are the successful local care receipts, not an arbitrary item name
  // mentioned while shopping, chatting or planning to feed the pet later.
  const named = event.detail.match(/^你用(.+)照料了我。?$/)
    ?? event.detail.match(event.kind === 'feed' ? /^你给我喂了(.+?)。?$/ : /^你给我(?:倒了|喝了)(.+?)。?$/);
  if (!named) return null;
  return ITEMS.find(item => item.name === named[1] && item.category === (event.kind === 'feed' ? 'food' : 'drink')) ?? null;
}
function playActivity(event: CompanionEvent): { id: string; name: string } | null {
  const a=event.activity;
  if(a?.type==='bubbles')return {id:'game:bubbles',name:'抓泡泡'};
  if(a?.type==='walk')return {id:'walk',name:'点点走'};
  if(a?.type==='butterfly')return {id:'butterfly',name:'和蝴蝶玩'};
  if(a?.type==='item'&&event.kind==='play-original'){
    const toy=ITEMS.find(item=>item.id===a.itemId&&item.category==='toy');
    if(toy)return {id:'toy:'+toy.id,name:toy.name};
  }
  if (event.kind === 'play') {
    if (/^你陪我在原地看了一会儿小蝴蝶。?$/.test(event.detail) || event.detail === '你回应我的小邀请，陪我在原地看了一会儿小蝴蝶。') return { id: 'butterfly', name: '看小蝴蝶' };
    if (/^我们一起玩了一会儿。?$/.test(event.detail) || event.detail === '你回应我的小邀请，我们一起玩了一会儿小球。') return { id: 'ball', name: '一起玩球' };
  }
  if (event.kind === 'pet' && (/^你轻轻摸了摸我。?$/.test(event.detail) || event.detail === '你答应我的小邀请，轻轻摸了摸我。')) return { id: 'pet', name: '轻轻摸摸' };
  if (event.kind === 'game') {
    const completed = event.detail.match(/^我们一起在[^《》]{1,40}完成了《([^《》]+)》，得到(?:10|[0-9])分，收获\d+摩尔豆。$/);
    if (completed && GAME_NAMES.includes(completed[1])) return { id: `game:${completed[1]}`, name: completed[1] };
  }
  return null;
}

/** A fresh view of the last seven days, never a second memory store. */
export function getPetHabits(memory: CompanionMemory, now = Date.now()): PetHabits {
  if (!Number.isFinite(now)) return { days: HABIT_DAYS, food: null, drink: null, play: null };
  const foods = new Map<string, HabitItem>(), drinks = new Map<string, HabitItem>(), plays = new Map<string, HabitActivity>();
  const seen = new Set<string>(), since = now - HABIT_DAYS * 86_400_000;
  for (const event of memory.events) {
    if (!Number.isFinite(event.at) || event.at > now || event.at < since || seen.has(event.id)) continue;
    seen.add(event.id);
    const item = careItem(event);
    if (item) increment(item.category === 'food' ? foods : drinks, { id: item.id, name: item.name, image: item.image, count: 1, lastAt: event.at });
    const activity = playActivity(event);
    if (activity) increment(plays, { ...activity, count: 1, lastAt: event.at });
  }
  return { days: HABIT_DAYS, food: top(foods), drink: top(drinks), play: top(plays) };
}
