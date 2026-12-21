import {gestureNames} from './leaf-gesture';
/** A self-directed gesture should yield when the owner asks to play. */
const INTERRUPTIBLE_ACTIONS = new Set([
  'idle','still','waiting','review','focus','look-around','watch-butterfly',
  'happy','waving','mood-joy','mood-content','mood-dozy','mood-grumpy',
  'read-alone','play-alone',...gestureNames,
]);

export interface InteractionState {
  action: string;
  timerRunning: boolean;
  careUntil: number;
  dizzyUntil: number;
}

export function animationBlockReason(state: InteractionState, now = Date.now()): string | null {
  if (state.timerRunning) return '专注计时还在走呢，等你忙完，我再陪你玩呀！';
  if (now < state.dizzyUntil || state.action === 'dizzy') return '晕乎乎的……让我缓一缓，再一起玩呀。';
  if (now < state.careUntil) return '我还在用手上这份用品呢，用完就来找你玩！';
  if(state.action.startsWith('ambient-'))return null;
  if (INTERRUPTIBLE_ACTIONS.has(state.action)) return null;
  if (state.action.startsWith('uploaded-') || state.action === 'play') return '我还在玩这一轮呀，等我玩完，或先叫我停下来吧！';
  if (state.action === 'spell' || state.action.startsWith('element-') || state.action.startsWith('skill-')) return '我还在展示本领呢，演完就来！';
  return '等我把这个动作做完呀，就快好啦！';
}
