interface ScreenBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DesktopChatBoxes {
  input: ScreenBox;
  reply: ScreenBox;
}

export interface ChatPanelGeometry {
  panelX: number;
  panelY: number;
  panelWidth: number;
  panelHeight: number;
  chatReplyX: number;
  chatReplyBottom: number;
  chatReplyWidth: number;
  chatReplyHeight: number;
}

export function desktopChatLayout(pet: ScreenBox, area: ScreenBox, scale?: number): DesktopChatBoxes;
export function chatPanelGeometry(boxes: DesktopChatBoxes, origin: Pick<ScreenBox, 'x' | 'y'>, scale?: number): ChatPanelGeometry;
