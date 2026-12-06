import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

export function useNativeChatAnchor(
  host: RefObject<HTMLDivElement | null>,
  native: boolean,
  chatActive: boolean,
  scale: number,
  petX: number,
  petY: number,
) {
  const anchor = useRef<{x:number;y:number}|null>(null);

  const sync = useCallback(() => {
    const layout = host.current, point = anchor.current;
    if (!layout || !point) return null;
    const x = (point.x - window.screenX) / scale;
    const y = (point.y - window.screenY) / scale;
    layout.style.setProperty('--desktop-chat-pet-x', `${x}px`);
    layout.style.setProperty('--desktop-chat-pet-y', `${y}px`);
    return { x, y };
  }, [host, scale]);

  const release = useCallback(() => {
    anchor.current = null;
    host.current?.style.removeProperty('--desktop-chat-pet-x');
    host.current?.style.removeProperty('--desktop-chat-pet-y');
  }, [host]);

  useLayoutEffect(() => {
    if (!native) return;
    // The resize event can precede the IPC state update by one paint. Align
    // the pet to the actual window origin before that frame is drawn.
    window.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      release();
    };
  }, [native, sync, release]);

  useLayoutEffect(() => {
    if (!anchor.current) return;
    sync();
    if (chatActive) return;
    const deadline = performance.now() + 250;
    let frame = 0;
    const settle = () => {
      const position = sync();
      if (!position || performance.now() >= deadline || (
        Math.abs(position.x - petX) <= .5 && Math.abs(position.y - petY) <= .5
      )) {
        release();
        return;
      }
      frame = requestAnimationFrame(settle);
    };
    frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }, [chatActive, petX, petY, sync, release]);

  function hold() {
    if (!native || anchor.current) return;
    const bounds = host.current?.querySelector('.compact-pet')?.getBoundingClientRect();
    if (!bounds) return;
    anchor.current = {
      x: window.screenX + bounds.x * scale,
      y: window.screenY + bounds.y * scale,
    };
    sync();
  }

  return { hold, release };
}
