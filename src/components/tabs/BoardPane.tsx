import { createContext, type ReactNode, useContext } from "react";
import { createPortal } from "react-dom";

export type SidePane = "topRight" | "bottomRight";
export type BoardPane = "left" | SidePane;

export const BoardPaneTargets = createContext<Partial<Record<BoardPane, HTMLElement | null>>>({});

export function BoardPanePortal({ pane, children }: { pane: BoardPane; children: ReactNode }) {
  const target = useContext(BoardPaneTargets)[pane];
  return target ? createPortal(children, target) : null;
}
