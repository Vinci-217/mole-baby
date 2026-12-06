const SCREEN_MARGIN = 4;
const CHAT_WIDTH = 220;
const INPUT_HEIGHT = 32;
const STATUS_AREA_CENTER = 209;
const REPLY_ABOVE_HEAD = 63;
const MAX_REPLY_HEIGHT = 97;
const CHAT_GAP = 8;

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

/** Place the two controls around the existing pet rectangle, in screen coordinates. */
export function desktopChatLayout(pet, area, scale = 1) {
  const pixels = value => Math.round(value * scale);
  const left = area.x + SCREEN_MARGIN;
  const right = Math.max(left + 1, area.x + area.width - SCREEN_MARGIN);
  const top = area.y + SCREEN_MARGIN;
  const bottom = Math.max(top + 1, area.y + area.height - SCREEN_MARGIN);
  const gap = pixels(CHAT_GAP);
  const width = Math.min(pixels(CHAT_WIDTH), right - left);
  const inputHeight = Math.min(pixels(INPUT_HEIGHT), bottom - top);
  const maxReplyHeight = Math.min(pixels(MAX_REPLY_HEIGHT), bottom - top);
  const centerX = clamp(Math.round(pet.x + (pet.width - width) / 2), left, right - width);

  const freeLeft = pet.x - gap - left;
  const freeRight = right - (pet.x + pet.width + gap);
  const placeOnLeft = freeLeft >= freeRight;
  const sideWidth = Math.min(width, Math.max(freeLeft, freeRight));
  const sideX = placeOnLeft ? pet.x - gap - sideWidth : pet.x + pet.width + gap;
  const canUseSide = sideWidth >= Math.min(width, pixels(CHAT_WIDTH / 2));

  const statusTop = pet.y + pixels(STATUS_AREA_CENTER - INPUT_HEIGHT / 2);
  const aboveHead = pet.y + pixels(REPLY_ABOVE_HEAD);
  const fitsStatusArea = statusTop >= top && statusTop + inputHeight <= bottom;
  const inputBeside = !fitsStatusArea && canUseSide;
  const input = {
    x: inputBeside ? sideX : centerX,
    y: clamp(fitsStatusArea || inputBeside ? statusTop : aboveHead - inputHeight, top, bottom - inputHeight),
    width: inputBeside ? sideWidth : width,
    height: inputHeight,
  };

  // Allow the normal bubble to shrink near the top, leaving enough room for a
  // short reply and a button. Fall back to the side if the head is at the edge.
  const headLimit = fitsStatusArea || inputBeside ? bottom : input.y - gap;
  const replyEdge = Math.min(aboveHead, headLimit);
  if (replyEdge - top >= Math.min(maxReplyHeight, pixels(64))) {
    const height = Math.min(maxReplyHeight, replyEdge - top);
    return { input, reply: { x: centerX, y: replyEdge - height, width, height } };
  }

  const sideLimit = inputBeside ? input.y - gap : bottom;
  if (canUseSide && sideLimit > top) {
    const height = Math.min(maxReplyHeight, sideLimit - top);
    const y = clamp(aboveHead + gap, top, sideLimit - height);
    return { input, reply: { x: sideX, y, width: sideWidth, height } };
  }

  // A very narrow work area may only have vertical room next to the input.
  const beforeInput = input.y - gap - top;
  const afterInput = bottom - input.y - input.height - gap;
  const aboveInput = beforeInput >= afterInput;
  const height = clamp(aboveInput ? beforeInput : afterInput, 1, maxReplyHeight);
  const y = clamp(aboveInput ? input.y - gap - height : input.y + input.height + gap, top, bottom - height);
  return { input, reply: { x: centerX, y, width, height } };
}

/** Convert physical rectangles for the renderer. Reply offsets follow the input. */
export function chatPanelGeometry({ input, reply }, origin, scale = 1) {
  return {
    panelX: (input.x - origin.x) / scale,
    panelY: (input.y - origin.y) / scale,
    panelWidth: input.width / scale,
    panelHeight: input.height / scale,
    chatReplyX: (reply.x - input.x) / scale,
    chatReplyBottom: (reply.y + reply.height - input.y) / scale,
    chatReplyWidth: reply.width / scale,
    chatReplyHeight: reply.height / scale,
  };
}
