import { ActionIcon, Button } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { atomWithStorage } from "jotai/utils";
import { useAtom } from "jotai";
import { type ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Mosaic, type MosaicNode } from "react-mosaic-component";
import { BoardPaneTargets, type BoardPane, type SidePane } from "./BoardPane";
import classes from "./BoardWorkspace.module.css";

const sidePanes: MosaicNode<BoardPane> = {
  direction: "column",
  first: "topRight",
  second: "bottomRight",
  splitPercentage: 68,
};

const wideLayout: MosaicNode<BoardPane> = {
  direction: "row",
  first: "left",
  second: sidePanes,
};

const compactLayout: MosaicNode<BoardPane> = {
  direction: "column",
  first: "left",
  second: "topRight",
  splitPercentage: 50,
};

const compactPlayLayout: MosaicNode<BoardPane> = { ...compactLayout, second: sidePanes };

interface SavedLayout {
  currentNode: MosaicNode<BoardPane> | null;
}

const wideLayoutAtom = atomWithStorage<SavedLayout>("windowsState", { currentNode: wideLayout });
const compactLayoutAtom = atomWithStorage<SavedLayout>("compactWindowsState", {
  currentNode: compactLayout,
});

const compactPlayLayoutAtom = atomWithStorage<SavedLayout>("compactPlayWindowsState", {
  currentNode: compactPlayLayout,
});

export type HiddenPanes = Partial<Record<SidePane, boolean>>;

function visibleLayout(
  node: MosaicNode<BoardPane>,
  hidden: HiddenPanes,
): MosaicNode<BoardPane> | null {
  if (typeof node === "string") {
    return node !== "left" && hidden[node] ? null : node;
  }

  const first = visibleLayout(node.first, hidden);
  const second = visibleLayout(node.second, hidden);
  return first && second ? { ...node, first, second } : (first ?? second);
}

// Keep the saved dimensions of panes that are currently hidden.
function updateSplits(
  full: MosaicNode<BoardPane>,
  visible: MosaicNode<BoardPane>,
  hidden: HiddenPanes,
): MosaicNode<BoardPane> {
  if (typeof full === "string") return full;
  if (!visibleLayout(full.first, hidden)) {
    return { ...full, second: updateSplits(full.second, visible, hidden) };
  }
  if (!visibleLayout(full.second, hidden)) {
    return { ...full, first: updateSplits(full.first, visible, hidden) };
  }
  if (typeof visible === "string") return full;

  return {
    ...full,
    splitPercentage: visible.splitPercentage,
    first: updateSplits(full.first, visible.first, hidden),
    second: updateSplits(full.second, visible.second, hidden),
  };
}

export function BoardWorkspace({
  compact,
  hasCompactNotation,
  singleRightPane = false,
  hidden,
  setHidden,
  children,
}: {
  compact: boolean;
  hasCompactNotation: boolean;
  singleRightPane?: boolean;
  hidden: HiddenPanes;
  setHidden: (hidden: HiddenPanes) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const layoutAtom = compact
    ? hasCompactNotation
      ? compactPlayLayoutAtom
      : compactLayoutAtom
    : wideLayoutAtom;
  const [saved, setSaved] = useAtom(layoutAtom);
  const [targets, setTargets] = useState<Partial<Record<BoardPane, HTMLElement | null>>>({});
  const targetRefs = useMemo(() => {
    const bind = (pane: BoardPane) => (element: HTMLDivElement | null) =>
      setTargets((current) => ({ ...current, [pane]: element }));

    return { left: bind("left"), topRight: bind("topRight"), bottomRight: bind("bottomRight") };
  }, []);

  const full =
    saved.currentNode ??
    (compact ? (hasCompactNotation ? compactPlayLayout : compactLayout) : wideLayout);
  const labels = {
    topRight: t("Board.Panels.Details", "Details"),
    bottomRight: t("Board.Tabs.Moves"),
  };
  const effectiveHidden: HiddenPanes = singleRightPane ? { ...hidden, bottomRight: true } : hidden;
  const panes: SidePane[] =
    singleRightPane || (compact && !hasCompactNotation)
      ? ["topRight"]
      : ["topRight", "bottomRight"];
  const closed = panes.filter((pane) => effectiveHidden[pane]);

  return (
    <BoardPaneTargets.Provider value={targets}>
      <div className={classes.workspace}>
        {closed.length > 0 && (
          <div className={classes.restore}>
            {closed.map((closedPane) => (
              <Button
                key={closedPane}
                size="compact-xs"
                variant="default"
                onClick={() => setHidden({ ...hidden, [closedPane]: false })}
              >
                {t("Board.Panels.Show", "Show {{panel}}", { panel: labels[closedPane] })}
              </Button>
            ))}
          </div>
        )}
        <div className={classes.layout}>
          <Mosaic<BoardPane>
            value={visibleLayout(full, effectiveHidden)}
            onChange={(node) => {
              if (!node) return;
              setSaved({ currentNode: updateSplits(full, node, effectiveHidden) });
            }}
            resize={{ minimumPaneSizePercentage: 0 }}
            renderTile={(pane) => (
              <section
                className={classes.pane}
                aria-label={pane === "left" ? undefined : labels[pane]}
              >
                {pane !== "left" && (
                  <div className={classes.header}>
                    <span>{labels[pane]}</span>
                    <ActionIcon
                      size="sm"
                      aria-label={t("Board.Panels.Close", "Close {{panel}}", {
                        panel: labels[pane],
                      })}
                      onClick={() => setHidden({ ...hidden, [pane]: true })}
                    >
                      <IconX size="0.875rem" />
                    </ActionIcon>
                  </div>
                )}
                <div className={classes.content} ref={targetRefs[pane]} />
              </section>
            )}
          />
        </div>
      </div>
      {children}
    </BoardPaneTargets.Provider>
  );
}
