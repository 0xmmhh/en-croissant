import { BoardPanePortal } from "@/components/tabs/BoardPane";
import { Button, Paper, Stack, Tabs } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import {
  IconDatabase,
  IconFileText,
  IconPlus,
  IconInfoCircle,
  IconNotes,
  IconTargetArrow,
  IconZoomCheck,
} from "@tabler/icons-react";
import { useLoaderData } from "@tanstack/react-router";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import type { Piece } from "chessops";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import {
  activeTabAtom,
  allEnabledAtom,
  autoSaveAtom,
  currentAnalysisTabAtom,
  currentBoardEditingAtom,
  currentPracticeTabAtom,
  currentReportModalOpenAtom,
  currentTabAtom,
  currentTabSelectedAtom,
  enableAllAtom,
  enginesAtom,
  isCompactLayoutAtom,
  practiceStateAtom,
  tabsAtom,
} from "@/state/atoms";
import { keyMapAtom } from "@/state/keybinds";
import { defaultPGN, getMainLine, getVariationLine } from "@/utils/chess";
import { gradeLiveMove } from "@/utils/liveMoveGrade";
import { firstAnnotationMoveGrade, liveMoveGradeToInfo, type MoveGrade } from "@/utils/moveGrades";
import { treeIteratorMainLine } from "@/utils/treeReducer";
import {
  createTab,
  getTabFile,
  isPersistentGameOrigin,
  saveToFile,
  startAutoSave,
  type Tab,
} from "@/utils/tabs";
import DetachedEval from "../common/DetachedEval";
import GameNotation from "../common/GameNotation";
import MoveControls from "../common/MoveControls";
import { TreeStateContext } from "../common/TreeStateContext";
import AnalysisPanel from "../panels/analysis/AnalysisPanel";
import AnnotationPanel from "../panels/annotation/AnnotationPanel";
import DatabasePanel from "../panels/database/DatabasePanel";
import InfoPanel from "../panels/info/InfoPanel";
import PracticePanel from "../panels/practice/PracticePanel";
import Board from "./Board";
import BoardControls from "./BoardControls";
import EditingCard from "./EditingCard";
import EvalListener from "./EvalListener";
import { terminalScore, useLiveGameAnalysis } from "./useLiveGameAnalysis";

export function AnalysisAutoSave({ tab }: { tab: Tab }) {
  const store = useContext(TreeStateContext)!;
  const autoSave = useAtomValue(autoSaveAtom);
  const setTabs = useSetAtom(tabsAtom);
  const { documentDir } = useLoaderData({ from: "/" });
  useEffect(() => {
    if (!autoSave || !isPersistentGameOrigin(tab)) return;
    return startAutoSave({ dir: documentDir, setTabs, tab, store });
  }, [autoSave, documentDir, setTabs, tab, store]);

  return null;
}

function BoardAnalysis() {
  const { t } = useTranslation();

  const [editingMode, setEditingMode] = useAtom(currentBoardEditingAtom);
  const toggleEditingMode = useCallback(
    (value?: boolean) => {
      setEditingMode((current) => value ?? !current);
    },
    [setEditingMode],
  );
  const [selectedPiece, setSelectedPiece] = useState<Piece | null>(null);
  const [currentTab, setCurrentTab] = useAtom(currentTabAtom);
  const setTabs = useSetAtom(tabsAtom);
  const setActiveTab = useSetAtom(activeTabAtom);
  const tabFile = getTabFile(currentTab);
  const { documentDir } = useLoaderData({ from: "/" });
  const boardRef = useRef(null);

  const store = useContext(TreeStateContext)!;

  const dirty = useStore(store, (s) => s.dirty);

  const reset = useStore(store, (s) => s.reset);
  const clearShapes = useStore(store, (s) => s.clearShapes);
  const setAnnotation = useStore(store, (s) => s.setAnnotation);

  const userSaveFile = useCallback(async () => {
    saveToFile({
      dir: documentDir,
      setTabs,
      tab: currentTab,
      store,
      isUserSave: true,
    });
  }, [setTabs, currentTab, documentDir, store]);

  const addGame = useCallback(() => {
    if (!tabFile) return;
    setCurrentTab((prev) => {
      if (prev.gameOrigin.kind !== "file" && prev.gameOrigin.kind !== "temp_file") {
        return prev;
      }
      return {
        ...prev,
        gameOrigin: {
          ...prev.gameOrigin,
          gameNumber: prev.gameOrigin.file.numGames,
          file: {
            ...prev.gameOrigin.file,
            numGames: prev.gameOrigin.file.numGames + 1,
          },
        },
      };
    });
    reset();
    writeTextFile(tabFile.path, `\n\n${defaultPGN()}\n\n`, {
      append: true,
    });
  }, [setCurrentTab, reset, tabFile]);

  const [, enable] = useAtom(enableAllAtom);
  const allEnabled = useAtomValue(allEnabledAtom);

  const keyMap = useAtomValue(keyMapAtom);

  const [, setAnalysisTab] = useAtom(currentAnalysisTabAtom);
  const [currentTabSelected, setCurrentTabSelected] = useAtom(currentTabSelectedAtom);
  const [, setReportModalOpen] = useAtom(currentReportModalOpenAtom);
  const practiceTabSelected = useAtomValue(currentPracticeTabAtom);
  const isRepertoire = tabFile?.metadata.type === "repertoire";
  const practicing = currentTabSelected === "practice" && practiceTabSelected === "train";
  const practiceState = useAtomValue(practiceStateAtom);
  const isPracticeRating = practicing && practiceState.phase === "correct";

  const root = useStore(store, (s) => s.root);
  const currentNode = useStore(store, (s) => s.currentNode());
  const position = useStore(store, (s) => s.position);
  const reportInProgress = useStore(store, (s) => s.report.inProgress);
  const engines = useAtomValue(enginesAtom);
  const stockfish = engines?.find(
    (engine) =>
      engine.type === "local" &&
      engine.loaded &&
      /stockfish/i.test(`${engine.name} ${engine.path.split(/[\\/]/).at(-1)}`),
  );
  const live = useLiveGameAnalysis(
    store,
    stockfish?.type === "local" ? stockfish.path : undefined,
    !reportInProgress && !practicing,
    currentTab.value,
    0,
  );
  const ply = position.length;
  const displayedMoves = useMemo(() => getVariationLine(root, position), [root, position]);
  const analysisMatchesBoard =
    live?.fen === root.fen && displayedMoves.every((move, index) => move === live.moves[index]);
  const lines = analysisMatchesBoard ? live?.lines[ply] : undefined;
  const finishedPosition = analysisMatchesBoard ? terminalScore(currentNode.fen) : null;
  const liveScore = finishedPosition ?? lines?.[0]?.score ?? null;
  const liveMoveGrades = useMemo(() => {
    const grades = new Map<number, MoveGrade>();
    if (live?.fen !== root.fen) return grades;
    const mainline = getMainLine(root);
    for (const { node, position } of treeIteratorMainLine(root)) {
      const index = position.length;
      if (!index) continue;
      const move = mainline[index - 1];
      if (!move || live.moves[index - 1] !== move) break;
      const before = live.lines[index - 1];
      const after = live.lines[index]?.[0]?.score ?? terminalScore(node.fen);
      const color = node.halfMoves % 2 ? "white" : "black";
      const grade = before && after ? gradeLiveMove(before, after, move, color) : undefined;
      if (grade) grades.set(index, liveMoveGradeToInfo(grade, t));
    }
    return grades;
  }, [live, root, t]);
  const annotationGrade = firstAnnotationMoveGrade(currentNode.annotations, t);
  const liveGrade = analysisMatchesBoard ? liveMoveGrades.get(ply) : undefined;
  const currentGrade = annotationGrade ?? liveGrade;

  const setPracticePath = useStore(store, (s) => s.setPracticePath);
  useEffect(() => {
    if (!practicing) {
      setPracticePath(null);
    }
  }, [practicing, setPracticePath]);

  useHotkeys([
    [keyMap.SAVE_FILE.keys, () => userSaveFile()],
    [keyMap.CLEAR_SHAPES.keys, () => clearShapes()],
  ]);
  useHotkeys([
    [keyMap.ANNOTATION_BRILLIANT.keys, () => !isPracticeRating && setAnnotation("!!")],
    [keyMap.ANNOTATION_GOOD.keys, () => !isPracticeRating && setAnnotation("!")],
    [keyMap.ANNOTATION_INTERESTING.keys, () => !isPracticeRating && setAnnotation("!?")],
    [keyMap.ANNOTATION_DUBIOUS.keys, () => !isPracticeRating && setAnnotation("?!")],
    [keyMap.ANNOTATION_MISTAKE.keys, () => !isPracticeRating && setAnnotation("?")],
    [keyMap.ANNOTATION_BLUNDER.keys, () => !isPracticeRating && setAnnotation("??")],
    [
      keyMap.PRACTICE_TAB.keys,
      () => {
        isRepertoire && setCurrentTabSelected("practice");
      },
    ],
    [keyMap.ANALYSIS_TAB.keys, () => setCurrentTabSelected("analysis")],
    [
      keyMap.GENERATE_REPORT.keys,
      (e) => {
        setCurrentTabSelected("analysis");
        setAnalysisTab("report");
        setReportModalOpen(true);
        e.preventDefault();
      },
    ],
    [keyMap.DATABASE_TAB.keys, () => setCurrentTabSelected("database")],
    [keyMap.ANNOTATE_TAB.keys, () => setCurrentTabSelected("annotate")],
    [keyMap.INFO_TAB.keys, () => setCurrentTabSelected("info")],
    [
      keyMap.TOGGLE_ALL_ENGINES.keys,
      (e) => {
        enable(!allEnabled);
        e.preventDefault();
      },
    ],
  ]);

  const isCompact = useAtomValue(isCompactLayoutAtom);

  const notationPanel = editingMode ? (
    <EditingCard
      boardRef={boardRef}
      setEditingMode={toggleEditingMode}
      selectedPiece={selectedPiece}
      setSelectedPiece={setSelectedPiece}
    />
  ) : (
    <Stack h="100%" gap="xs">
      <DetachedEval />
      <GameNotation
        topBar
        moveGrades={liveMoveGrades}
        showBranchChoices={!practicing}
        controls={
          <BoardControls
            editingMode={editingMode}
            toggleEditingMode={toggleEditingMode}
            dirty={dirty}
            saveFile={userSaveFile}
          />
        }
      />
      <MoveControls />
      {!isRepertoire && (
        <Button
          variant="filled"
          onClick={() =>
            void createTab({
              tab: { name: t("Home.NewGame"), type: "play" },
              setTabs,
              setActiveTab,
            })
          }
          leftSection={<IconPlus />}
        >
          {t("Home.NewGame", "New Game")}
        </Button>
      )}
    </Stack>
  );

  return (
    <>
      <EvalListener />
      <BoardPanePortal pane="left">
        <Board
          practicing={practicing}
          editingMode={editingMode}
          boardRef={boardRef}
          selectedPiece={selectedPiece}
          liveEvaluation={
            currentGrade
              ? {
                  score: liveScore ?? currentNode.score,
                  grade: currentGrade,
                }
              : undefined
          }
          liveLines={lines}
        />
      </BoardPanePortal>
      <BoardPanePortal pane="topRight">
        <Paper
          withBorder
          style={{
            height: "100%",
          }}
          pos="relative"
        >
          <Tabs
            w="100%"
            h="100%"
            value={currentTabSelected}
            onChange={(v) => setCurrentTabSelected(v || (isCompact ? "moves" : "info"))}
            keepMounted={false}
            activateTabWithKeyboard={false}
            style={{
              display: "flex",
              flexDirection: "column",
            }}
            styles={{
              tabLabel: {
                flex: 0,
              },
              tab: {
                display: "flex",
                justifyContent: "center",
                gap: "0.3rem",
              },
            }}
          >
            <Tabs.List grow>
              {isCompact && (
                <Tabs.Tab value="moves" leftSection={<IconFileText size="1rem" />}>
                  {t("Board.Tabs.Moves")}
                </Tabs.Tab>
              )}
              {isRepertoire && (
                <Tabs.Tab value="practice" leftSection={<IconTargetArrow size="1rem" />}>
                  {t("Board.Tabs.Practice")}
                </Tabs.Tab>
              )}
              <Tabs.Tab value="analysis" leftSection={<IconZoomCheck size="1rem" />}>
                {t("Board.Tabs.Analysis")}
              </Tabs.Tab>
              <Tabs.Tab value="database" leftSection={<IconDatabase size="1rem" />}>
                {t("Board.Tabs.Database")}
              </Tabs.Tab>
              <Tabs.Tab value="annotate" leftSection={<IconNotes size="1rem" />}>
                {t("Board.Tabs.Annotate")}
              </Tabs.Tab>
              <Tabs.Tab value="info" leftSection={<IconInfoCircle size="1rem" />}>
                {t("Board.Tabs.Info")}
              </Tabs.Tab>
            </Tabs.List>
            {isCompact && (
              <Tabs.Panel value="moves" flex={1} style={{ overflowY: "hidden" }}>
                {notationPanel}
              </Tabs.Panel>
            )}
            {isRepertoire && (
              <Tabs.Panel value="practice" flex={1} style={{ overflowY: "hidden" }}>
                <PracticePanel />
              </Tabs.Panel>
            )}
            <Tabs.Panel value="info" flex={1} style={{ overflowY: "hidden" }}>
              <InfoPanel addGame={addGame} />
            </Tabs.Panel>
            <Tabs.Panel value="database" flex={1} style={{ overflowY: "hidden" }}>
              <DatabasePanel />
            </Tabs.Panel>
            <Tabs.Panel value="annotate" flex={1} style={{ overflowY: "hidden" }}>
              <AnnotationPanel />
            </Tabs.Panel>
            <Tabs.Panel value="analysis" flex={1} style={{ overflowY: "hidden" }}>
              <AnalysisPanel />
            </Tabs.Panel>
          </Tabs>
        </Paper>
      </BoardPanePortal>
      {!isCompact && <BoardPanePortal pane="bottomRight">{notationPanel}</BoardPanePortal>}
    </>
  );
}

export default BoardAnalysis;
