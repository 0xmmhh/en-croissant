import { BoardPanePortal } from "@/components/tabs/BoardPane";
import {
  ActionIcon,
  Box,
  Button,
  Checkbox,
  Divider,
  Group,
  NumberInput,
  Paper,
  ScrollArea,
  SegmentedControl,
  Stack,
  Tabs,
  Text,
  Tooltip,
} from "@mantine/core";
import { useToggle } from "@mantine/hooks";
import {
  IconArrowsExchange,
  IconChartLine,
  IconFileText,
  IconInfoCircle,
  IconMedal,
  IconPlayerStop,
  IconPlus,
  IconX,
  IconZoomCheck,
} from "@tabler/icons-react";
import { open } from "@tauri-apps/plugin-dialog";
import type { Color, Piece } from "chessops";
import { makeUci } from "chessops";
import { INITIAL_FEN } from "chessops/fen";
import { useAtom, useAtomValue } from "jotai";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";
import { useStore } from "zustand";
import type { Outcome } from "@/bindings";
import {
  commands,
  type EngineLog,
  events,
  type GameConfig,
  type GameResult,
  type PlayerConfig,
} from "@/bindings";
import type { ChessgroundRef } from "@/chessground/Chessground";
import {
  activeTabAtom,
  autoLiveMinGamesAtom,
  backgroundGraderDepthAtom,
  backgroundGraderEnabledAtom,
  flipBoardAfterMoveAtom,
  liveSourceAtom,
  type LiveSource,
  currentGameIdAtom,
  currentGameStateAtom,
  currentPlayersAtom,
  enginesAtom,
  gameInputColorAtom,
  gameOpeningBookEnabledAtom,
  gameOpeningBookMaxPlyAtom,
  gameOpeningBookPathAtom,
  gamePlayer1SettingsAtom,
  gamePlayer2SettingsAtom,
  gameSameTimeControlAtom,
  tabsAtom,
} from "@/state/atoms";
import { getMainLine, getVariationLine } from "@/utils/chess";
import { gradeLiveMove } from "@/utils/liveMoveGrade";
import { positionFromFen } from "@/utils/chessops";
import { liveMoveGradeToInfo, type MoveGrade } from "@/utils/moveGrades";
import { formatNumber } from "@/utils/format";
import { type GameHeaders, treeIteratorMainLine } from "@/utils/treeReducer";
import { takeBackGameMove } from "@/utils/takeBackGameMove";
import { unwrap } from "@/utils/unwrap";
import EngineLogsView from "../common/EngineLogsView";
import FileInput from "../common/FileInput";
import GameInfo from "../common/GameInfo";
import GameNotation from "../common/GameNotation";
import MoveControls from "../common/MoveControls";
import { TreeStateContext } from "../common/TreeStateContext";
import Board from "./Board";
import BoardControls from "./BoardControls";
import EditingCard from "./EditingCard";
import LiveAnalysisPanel from "./LiveAnalysisPanel";
import ResignHoldButton from "./ResignHoldButton";
import DatabaseLivePanel from "./DatabaseLivePanel";
import { useDatabaseLiveData } from "./useDatabaseLiveData";
import { terminalScore, useLiveGameAnalysis } from "./useLiveGameAnalysis";
import { OpponentForm, type OpponentSettings } from "./OpponentForm";

function gameResultToOutcome(result: GameResult): Outcome {
  if (result.type === "whiteWins") return "1-0";
  if (result.type === "blackWins") return "0-1";
  return "1/2-1/2";
}

type BackendMove = { uci: string; clock: number | null };

function mapBackendMoves(moves: { uci: string; clock: bigint | null }[]): BackendMove[] {
  return moves.map((m) => ({
    uci: m.uci,
    clock: m.clock !== null ? Number(m.clock) : null,
  }));
}

function BoardGame({ tabId }: { tabId: string }) {
  const { t } = useTranslation();
  const activeTab = useAtomValue(activeTabAtom);

  const [editingMode, toggleEditingMode] = useToggle();
  const [selectedPiece, setSelectedPiece] = useState<Piece | null>(null);

  const [inputColor, setInputColor] = useAtom(gameInputColorAtom);
  function cycleColor() {
    setInputColor((prev) =>
      match(prev)
        .with("white", () => "black" as const)
        .with("black", () => "random" as const)
        .with("random", () => "white" as const)
        .exhaustive(),
    );
  }

  const [player1Settings, setPlayer1Settings] = useAtom(gamePlayer1SettingsAtom);
  const [player2Settings, setPlayer2Settings] = useAtom(gamePlayer2SettingsAtom);

  const [randomSeed, setRandomSeed] = useState(0);
  const randomIsPlayer1White = useMemo(() => Math.random() > 0.5, [inputColor, randomSeed]);

  function getPlayers() {
    const isPlayer1White = inputColor === "random" ? randomIsPlayer1White : inputColor === "white";
    return {
      white: isPlayer1White ? player1Settings : player2Settings,
      black: isPlayer1White ? player2Settings : player1Settings,
    };
  }

  const store = useContext(TreeStateContext)!;
  const root = useStore(store, (s) => s.root);
  const headers = useStore(store, (s) => s.headers);
  const setFen = useStore(store, (s) => s.setFen);
  const setHeaders = useStore(store, (s) => s.setHeaders);
  const setResult = useStore(store, (s) => s.setResult);
  const resetTree = useStore(store, (s) => s.reset);

  const [, setTabs] = useAtom(tabsAtom);
  const autoFlipBoard = useAtomValue(flipBoardAfterMoveAtom);

  const boardRef = useRef(null);
  const cgRef = useRef<ChessgroundRef>(null);
  const [gameState, setGameState] = useAtom(currentGameStateAtom);
  const [players, setPlayers] = useAtom(currentPlayersAtom);

  const [whiteTime, setWhiteTime] = useState<number | null>(null);
  const [blackTime, setBlackTime] = useState<number | null>(null);
  const [gameId, setGameId] = useAtom(currentGameIdAtom);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [liveRetry, setLiveRetry] = useState(0);
  const [liveSource, setLiveSource] = useAtom(liveSourceAtom);
  const [autoMinGames, setAutoMinGames] = useAtom(autoLiveMinGamesAtom);
  const [graderEnabled, setGraderEnabled] = useAtom(backgroundGraderEnabledAtom);
  const graderDepth = useAtomValue(backgroundGraderDepthAtom);
  const [detailsTab, setDetailsTab] = useState<"moves" | "live">("moves");
  const [infoOpen, setInfoOpen] = useState(false);
  const openingBookRef = useRef<HTMLDivElement>(null);
  const engines = useAtomValue(enginesAtom);
  const stockfish = engines?.find(
    (engine) =>
      engine.type === "local" &&
      engine.loaded &&
      /stockfish/i.test(`${engine.name} ${engine.path.split(/[\\/]/).at(-1)}`),
  );
  const currentNode = useStore(store, (state) => state.currentNode());
  const position = useStore(store, (state) => state.position);
  const stockfishPath = stockfish?.type === "local" ? stockfish.path : undefined;
  const humanColors = useMemo<Color[]>(() => {
    if (players.white.type === "human" && players.black.type === "human") return ["white", "black"];
    if (players.white.type === "human") return ["white"];
    if (players.black.type === "human") return ["black"];
    return [];
  }, [players.white.type, players.black.type]);

  const effectiveDetailsTab = gameState === "gameOver" ? "moves" : detailsTab;
  const dbLiveEnabled =
    gameState !== "settingUp" &&
    effectiveDetailsTab === "live" &&
    (liveSource === "database" || liveSource === "auto");
  const dbLiveData = useDatabaseLiveData(dbLiveEnabled, currentNode.fen, tabId);

  const autoUsesStockfish =
    liveSource === "auto" &&
    gameState !== "settingUp" &&
    effectiveDetailsTab === "live" &&
    Boolean(
      dbLiveData.noLocalDatabase ||
      dbLiveData.missingExplorerToken ||
      dbLiveData.error ||
      (!dbLiveData.loading && dbLiveData.playableTotal < autoMinGames),
    );
  const stockfishLiveOn = liveSource === "stockfish" && liveEnabled && gameState === "playing";
  const stockfishActive =
    gameState === "playing" &&
    ((liveSource === "stockfish" && liveEnabled) ||
      (effectiveDetailsTab === "live" && autoUsesStockfish));

  const live = useLiveGameAnalysis(store, stockfishPath, stockfishActive, gameId, liveRetry);
  const graderLive = useLiveGameAnalysis(
    store,
    stockfishPath,
    gameState !== "settingUp" && !stockfishActive && graderEnabled,
    gameId,
    0,
    graderDepth,
  );

  const ply = position.length;
  const displayedMoves = useMemo(() => getVariationLine(root, position), [root, position]);
  const analysisMatchesBoard =
    stockfishActive &&
    live?.fen === root.fen &&
    displayedMoves.every((move, index) => move === live.moves[index]);
  const lines = analysisMatchesBoard ? live?.lines[ply] : undefined;
  const finishedPosition = analysisMatchesBoard ? terminalScore(currentNode.fen) : null;
  const score = finishedPosition ?? lines?.[0]?.score ?? null;
  const onMainline = position.every((index) => index === 0);

  const moveGrades = useMemo(() => {
    const grades = new Map<number, MoveGrade>();
    const source = stockfishActive ? live : graderLive;
    if (!source || source.fen !== root.fen) return grades;
    const mainline = getMainLine(root);
    for (const { node, position } of treeIteratorMainLine(root)) {
      const index = position.length;
      if (!index) continue;
      const color: Color = node.halfMoves % 2 ? "white" : "black";
      if (!humanColors.includes(color)) continue;
      const move = mainline[index - 1];
      if (!move || source.moves[index - 1] !== move) break;
      const before = source.lines[index - 1];
      const after = source.lines[index]?.[0]?.score ?? terminalScore(node.fen);
      const g = before && after ? gradeLiveMove(before, after, move, color) : undefined;
      if (g) grades.set(index, liveMoveGradeToInfo(g, t));
    }
    return grades;
  }, [stockfishActive, live, graderLive, root, humanColors, t]);

  const grade = onMainline ? moveGrades.get(ply) : undefined;

  const [logsOpened, toggleLogsOpened] = useToggle();
  const [logsColor, setLogsColor] = useState<"white" | "black">("white");
  const [engineLogs, setEngineLogs] = useState<EngineLog[]>([]);
  const [openingBookPath, setOpeningBookPath] = useAtom(gameOpeningBookPathAtom);
  const [openingBookEnabled, setOpeningBookEnabled] = useAtom(gameOpeningBookEnabledAtom);
  const [openingBookMaxPly, setOpeningBookMaxPly] = useAtom(gameOpeningBookMaxPlyAtom);

  useEffect(() => {
    if (!openingBookEnabled || gameState !== "settingUp") return;
    const frame = requestAnimationFrame(() => {
      openingBookRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [openingBookEnabled, gameState]);

  const hasEngine = players.white.type === "engine" || players.black.type === "engine";

  const isPlayerVsEngine =
    (players.white.type === "human" && players.black.type === "engine") ||
    (players.black.type === "human" && players.white.type === "engine");

  const isHumanVsHuman = players.white.type === "human" && players.black.type === "human";

  const fetchEngineLogs = useCallback(async () => {
    if (!gameId || !hasEngine) return;
    let color = logsColor;
    if (players.white.type === "human" && players.black.type === "engine") {
      color = "black";
    } else if (players.black.type === "human" && players.white.type === "engine") {
      color = "white";
    }
    const result = await commands.getGameEngineLogs(gameId, color);
    if (result.status === "ok") {
      setEngineLogs(result.data);
    }
  }, [gameId, logsColor, hasEngine, players.white.type, players.black.type]);

  useEffect(() => {
    if (logsOpened) {
      fetchEngineLogs();
    }
  }, [logsOpened, fetchEngineLogs]);

  const syncTreeWithMoves = useCallback(
    (backendMoves: BackendMove[]) => {
      const treeMoves: string[] = [];
      let node = root;
      while (node.children.length > 0) {
        node = node.children[0];
        if (node.move) {
          treeMoves.push(makeUci(node.move));
        }
      }

      let needsReset = false;
      for (let i = 0; i < treeMoves.length; i++) {
        if (i >= backendMoves.length || treeMoves[i] !== backendMoves[i].uci) {
          needsReset = true;
          break;
        }
      }

      if (needsReset) {
        setFen(root.fen);
        store.getState().appendMoves(backendMoves);
        return true;
      }

      if (backendMoves.length > treeMoves.length) {
        store.getState().appendMoves(backendMoves.slice(treeMoves.length));
        return true;
      }

      return false;
    },
    [root, setFen, store],
  );

  const [pos, error] = useMemo(() => {
    let node = root;
    while (node.children.length > 0) {
      node = node.children[0];
    }
    return positionFromFen(node.fen);
  }, [root]);

  useEffect(() => {
    if (gameState !== "playing" || !isHumanVsHuman || !autoFlipBoard || !pos) return;

    const { headers, setHeaders } = store.getState();
    if (headers.orientation !== pos.turn) {
      setHeaders({ ...headers, orientation: pos.turn });
    }
  }, [gameState, isHumanVsHuman, autoFlipBoard, pos, headers.orientation, store]);

  function toPlayerConfig(settings: OpponentSettings): PlayerConfig {
    if (settings.type === "human") {
      return {
        type: "human",
        name: settings.name ?? "Player",
      };
    }
    return {
      type: "engine",
      name: settings.engine?.name ?? "Engine",
      path: settings.engine?.path ?? "",
      options: (settings.engineSettings ?? settings.engine?.settings ?? [])
        .filter((s) => s.name !== "MultiPV")
        .map((s) => ({
          name: s.name,
          value: s.value?.toString() ?? "",
        })),
      go: settings.timeControl ? null : settings.go,
    };
  }

  function getTreeMoves(): string[] {
    const moves: string[] = [];
    let node = root;
    while (node.children.length > 0) {
      node = node.children[0];
      if (node.move) {
        moves.push(makeUci(node.move));
      }
    }
    return moves;
  }

  function buildGameConfig(playerSettings: ReturnType<typeof getPlayers>): GameConfig {
    return {
      white: toPlayerConfig(playerSettings.white),
      black: toPlayerConfig(playerSettings.black),
      whiteTimeControl: playerSettings.white.timeControl
        ? {
            initialTime: playerSettings.white.timeControl.seconds,
            increment: playerSettings.white.timeControl.increment ?? 0,
          }
        : null,
      blackTimeControl: playerSettings.black.timeControl
        ? {
            initialTime: playerSettings.black.timeControl.seconds,
            increment: playerSettings.black.timeControl.increment ?? 0,
          }
        : null,
      initialFen: root.fen === INITIAL_FEN ? null : root.fen,
      initialMoves: getTreeMoves(),
      openingBook:
        openingBookEnabled && openingBookPath
          ? { path: openingBookPath, maxPly: Math.max(1, openingBookMaxPly) }
          : null,
    } as GameConfig;
  }

  const prewarmPlayerSettings = getPlayers();
  const prewarmPlayerConfigKey = JSON.stringify([
    toPlayerConfig(prewarmPlayerSettings.white),
    toPlayerConfig(prewarmPlayerSettings.black),
  ]);
  const prewarmConfigKey = useMemo(() => {
    if (gameState !== "settingUp" || starting || activeTab !== tabId) return "";
    const [white, black] = JSON.parse(prewarmPlayerConfigKey) as [PlayerConfig, PlayerConfig];
    return JSON.stringify({
      white,
      black,
      whiteTimeControl: null,
      blackTimeControl: null,
      initialFen: root.fen === INITIAL_FEN ? null : root.fen,
      initialMoves: [],
      openingBook: null,
    } satisfies GameConfig);
  }, [gameState, starting, activeTab, tabId, root.fen, prewarmPlayerConfigKey]);

  useEffect(() => {
    if (gameState !== "settingUp" || starting || !prewarmConfigKey) return;
    const warmGameId = `${tabId}-game`;
    const timer = window.setTimeout(() => {
      void commands
        .prepareGameEngine(warmGameId, JSON.parse(prewarmConfigKey) as GameConfig)
        .catch(() => undefined);
    }, 300);

    return () => {
      window.clearTimeout(timer);
      if (!startingRef.current) {
        void commands.cancelGameEnginePreload(warmGameId).catch(() => undefined);
      }
    };
  }, [activeTab, gameState, starting, prewarmConfigKey]);

  async function startGame() {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);

    const playerSettings = getPlayers();
    setPlayers(playerSettings);

    const boardOrientation =
      playerSettings.black.type === "human" && playerSettings.white.type === "engine"
        ? "black"
        : "white";

    const newGameId = `${tabId}-game`;
    setGameId(newGameId);
    const config = buildGameConfig(playerSettings);

    try {
      const result = await commands.startGame(newGameId, config);
      const state = unwrap(result);

      setWhiteTime(state.whiteTime !== null ? Number(state.whiteTime) : null);
      setBlackTime(state.blackTime !== null ? Number(state.blackTime) : null);

      setGameState("playing");

      setFen(state.initialFen);
      store.getState().appendMoves(mapBackendMoves(state.moves));

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10).replace(/-/g, ".");
      const timeStr = now.toISOString().slice(11, 19);

      const whiteIsEngine = playerSettings.white.type === "engine";
      const blackIsEngine = playerSettings.black.type === "engine";
      let eventStr = "Casual Game";
      if (whiteIsEngine && blackIsEngine) {
        eventStr = "Engine Match";
      } else if (whiteIsEngine || blackIsEngine) {
        eventStr = "Player vs Engine";
      } else {
        eventStr = "Player Match";
      }

      const formatTimeControl = (settings: OpponentSettings): string => {
        if (!settings.timeControl) return "-";
        const seconds = settings.timeControl.seconds / 1000;
        const increment = (settings.timeControl.increment ?? 0) / 1000;
        return increment ? `${seconds}+${increment}` : `${seconds}`;
      };

      const whiteTimeControl = formatTimeControl(playerSettings.white);
      const blackTimeControl = formatTimeControl(playerSettings.black);
      const sameTimeControl = whiteTimeControl === blackTimeControl;

      const newHeaders: Partial<GameHeaders> = {
        white: state.whitePlayer,
        black: state.blackPlayer,
        event: eventStr,
        site: "En Croissant",
        date: dateStr,
        time: timeStr,
        time_control: undefined,
        orientation: boardOrientation,
      };

      if (sameTimeControl) {
        if (whiteTimeControl !== "-") {
          newHeaders.time_control = whiteTimeControl;
        }
      } else {
        newHeaders.white_time_control = whiteTimeControl;
        newHeaders.black_time_control = blackTimeControl;
      }

      if (playerSettings.white.type === "engine") {
        newHeaders.white_elo = playerSettings.white.engine?.elo ?? undefined;
      }

      if (playerSettings.black.type === "engine") {
        newHeaders.black_elo = playerSettings.black.engine?.elo ?? undefined;
      }

      setHeaders({
        ...headers,
        ...newHeaders,
        fen: state.initialFen,
      });

      setTabs((prev) =>
        prev.map((tab) =>
          tab.value === tabId
            ? { ...tab, name: `${state.whitePlayer} vs. ${state.blackPlayer}` }
            : tab,
        ),
      );
    } catch (err) {
      console.error("Failed to start game:", err);
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }

  const handleHumanMove = useCallback(
    async (uci: string) => {
      if (!gameId || gameState !== "playing") return;
      try {
        await commands.makeGameMove(gameId, uci);
      } catch (err) {
        console.error("Failed to make move:", err);
      }
    },
    [gameId, gameState],
  );

  const pendingMovesRef = useRef<{ uci: string; clock: number | null }[] | null>(null);
  const pendingTimesRef = useRef<{
    white: number | null;
    black: number | null;
  } | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const THROTTLE_MS = 150;

  const syncTreeWithMovesRef = useRef(syncTreeWithMoves);
  syncTreeWithMovesRef.current = syncTreeWithMoves;

  const applyPendingUpdates = useCallback(() => {
    if (pendingMovesRef.current) {
      syncTreeWithMovesRef.current(pendingMovesRef.current);
      pendingMovesRef.current = null;
    }
    if (pendingTimesRef.current) {
      setWhiteTime(pendingTimesRef.current.white);
      setBlackTime(pendingTimesRef.current.black);
      pendingTimesRef.current = null;
    }
    throttleTimerRef.current = null;

    setTimeout(() => {
      cgRef.current?.playPremove();
    }, 0);
  }, []);

  const scheduleUpdate = useCallback(() => {
    if (!throttleTimerRef.current) {
      throttleTimerRef.current = setTimeout(applyPendingUpdates, THROTTLE_MS);
    }
  }, [applyPendingUpdates]);

  const onTakeBack = useCallback(async () => {
    if (!gameId || gameState !== "playing") return;
    await takeBackGameMove(gameId, null);
  }, [gameId, gameState]);

  useEffect(() => {
    if (gameState !== "playing" || !gameId) return;

    const currentGameId = gameId;

    const unlistenMove = events.gameMoveEvent.listen(({ payload }) => {
      if (payload.gameId !== currentGameId) return;

      pendingMovesRef.current = mapBackendMoves(payload.moves);
      pendingTimesRef.current = {
        white: payload.whiteTime !== null ? Number(payload.whiteTime) : null,
        black: payload.blackTime !== null ? Number(payload.blackTime) : null,
      };
      scheduleUpdate();
    });

    const unlistenClock = events.clockUpdateEvent.listen(({ payload }) => {
      if (payload.gameId !== currentGameId) return;
      setWhiteTime(payload.whiteTime !== null ? Number(payload.whiteTime) : null);
      setBlackTime(payload.blackTime !== null ? Number(payload.blackTime) : null);
    });

    const unlistenGameOver = events.gameOverEvent.listen(({ payload }) => {
      if (payload.gameId !== currentGameId) return;

      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
      pendingMovesRef.current = null;
      pendingTimesRef.current = null;

      syncTreeWithMovesRef.current(mapBackendMoves(payload.moves));

      setGameState("gameOver");
      setResult(gameResultToOutcome(payload.result));
    });

    return () => {
      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
      unlistenMove.then((f) => f());
      unlistenClock.then((f) => f());
      unlistenGameOver.then((f) => f());
    };
  }, [gameId, gameState, scheduleUpdate, setGameState, setResult]);

  useEffect(() => {
    if (gameState === "playing" && gameId) {
      commands.getGameState(gameId).then((result) => {
        if (result.status === "ok") {
          const state = result.data;

          syncTreeWithMovesRef.current(mapBackendMoves(state.moves));

          setWhiteTime(state.whiteTime !== null ? Number(state.whiteTime) : null);
          setBlackTime(state.blackTime !== null ? Number(state.blackTime) : null);

          if (state.status !== "playing") {
            setGameState("gameOver");
            if (typeof state.status === "object" && "finished" in state.status) {
              setResult(gameResultToOutcome(state.status.finished.result));
            }
          }
        }
      });
    }
  }, [gameId, gameState, setGameState, setResult]);

  const movable = useMemo(() => {
    if (players.white.type === "human" && players.black.type === "human") {
      return "turn";
    }
    if (players.white.type === "human") {
      return "white";
    }
    if (players.black.type === "human") {
      return "black";
    }
    return "none";
  }, [players]);

  const [sameTimeControl, setSameTimeControl] = useAtom(gameSameTimeControlAtom);

  const onePlayerIsEngine = players.white.type !== players.black.type;
  const isEngineVsEngine = players.white.type === "engine" && players.black.type === "engine";

  function getResignationLosingColor(): "white" | "black" {
    if (isPlayerVsEngine) {
      return players.white.type === "human" ? "white" : "black";
    }
    return pos?.turn === "white" ? "white" : "black";
  }

  async function handleAbort() {
    if (!gameId) return;
    await commands.abortGame(gameId);
    setGameState("gameOver");
    setResult("*");
  }

  async function handleResign() {
    if (!gameId) return;
    const losingColor = getResignationLosingColor();
    await commands.resignGame(gameId, losingColor);
  }

  async function handleNewGame() {
    setGameId(null);
    setLiveEnabled(false);
    setDetailsTab("moves");
    setInfoOpen(false);
    setGameState("settingUp");
    setWhiteTime(null);
    setBlackTime(null);
    setRandomSeed((seed) => seed + 1);
    resetTree();
  }

  async function handleSelectOpeningBook() {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Opening Book",
          extensions: ["pgn", "epd", "bin", "zip"],
        },
      ],
    });

    if (typeof selected === "string") {
      setOpeningBookPath(selected);
    }
  }

  const movesControls = (
    <Stack gap="xs" align="center">
      <BoardControls
        editingMode={false}
        toggleEditingMode={toggleEditingMode}
        dirty={false}
        canTakeBack={onePlayerIsEngine}
        onTakeBack={onTakeBack}
        disableVariations
        allowEditing={false}
      />
      <Tooltip label={t("Board.Tabs.Info")} position="right">
        <ActionIcon
          aria-label={t("Board.Tabs.Info")}
          onClick={() => setInfoOpen((prev) => !prev)}
          style={infoOpen ? { outline: "1px solid var(--ui-border)" } : undefined}
        >
          <IconInfoCircle size="1.2rem" />
        </ActionIcon>
      </Tooltip>
      <Tooltip
        label={
          graderEnabled
            ? t("Board.Live.GraderOn", "Background move grading: on")
            : t("Board.Live.GraderOff", "Background move grading: off")
        }
        position="right"
      >
        <ActionIcon
          aria-label={t("Board.Live.GraderToggle", "Toggle background move grading")}
          onClick={() => setGraderEnabled((prev) => !prev)}
          style={graderEnabled ? undefined : { opacity: 0.4 }}
        >
          <IconMedal size="1.2rem" />
        </ActionIcon>
      </Tooltip>
      {hasEngine && (
        <Tooltip label={t("Board.EngineLogs", "Engine Logs")} position="right">
          <ActionIcon
            aria-label={t("Board.EngineLogs", "Engine Logs")}
            onClick={() => toggleLogsOpened()}
          >
            <IconFileText size="1.2rem" />
          </ActionIcon>
        </Tooltip>
      )}
    </Stack>
  );

  return (
    <>
      <BoardPanePortal pane="left">
        <Board
          editingMode={gameState === "settingUp" && editingMode}
          viewOnly={gameState !== "playing" && !editingMode}
          disableVariations
          boardRef={boardRef}
          movable={gameState === "settingUp" && editingMode ? "none" : movable}
          whiteTime={gameState === "playing" ? (whiteTime ?? undefined) : undefined}
          blackTime={gameState === "playing" ? (blackTime ?? undefined) : undefined}
          onMove={handleHumanMove}
          selectedPiece={selectedPiece}
          cgRef={cgRef}
          enablePremoves={isPlayerVsEngine && gameState === "playing"}
          moveGrade={grade}
          liveEvaluation={
            stockfishActive && analysisMatchesBoard
              ? {
                  score,
                  grade,
                }
              : undefined
          }
          liveLines={stockfishActive ? lines : undefined}
        />
      </BoardPanePortal>
      <BoardPanePortal pane="topRight">
        <Paper withBorder shadow="sm" p="md" h="100%">
          {logsOpened ? (
            <EngineLogsView
              logs={engineLogs}
              onRefresh={fetchEngineLogs}
              additionalControls={
                <>
                  {players.white.type === "engine" && players.black.type === "engine" ? (
                    <SegmentedControl
                      value={logsColor}
                      onChange={(value) => setLogsColor(value as "white" | "black")}
                      data={[
                        { value: "white", label: "White" },
                        { value: "black", label: "Black" },
                      ]}
                    />
                  ) : (
                    <div />
                  )}
                  <ActionIcon flex={0} onClick={() => toggleLogsOpened()} aria-label="Close logs">
                    <IconX size="1.2rem" />
                  </ActionIcon>
                </>
              }
            />
          ) : gameState === "settingUp" && editingMode ? (
            <Stack h="100%" gap="xs">
              <EditingCard
                boardRef={boardRef}
                setEditingMode={toggleEditingMode}
                selectedPiece={selectedPiece}
                setSelectedPiece={setSelectedPiece}
              />
            </Stack>
          ) : gameState === "settingUp" ? (
            <Stack h="100%" gap={0}>
              <ScrollArea style={{ flex: 1 }} offsetScrollbars>
                <Stack gap="sm">
                  <Group>
                    <Text flex={1} ta="center" fz="lg" fw="bold">
                      {match(inputColor)
                        .with("white", () => "White")
                        .with("random", () => "Random")
                        .with("black", () => "Black")
                        .exhaustive()}
                    </Text>
                    <ActionIcon onClick={cycleColor}>
                      <IconArrowsExchange />
                    </ActionIcon>
                    <Text flex={1} ta="center" fz="lg" fw="bold">
                      {match(inputColor)
                        .with("white", () => "Black")
                        .with("random", () => "Random")
                        .with("black", () => "White")
                        .exhaustive()}
                    </Text>
                  </Group>
                  <Box flex={1}>
                    <Group style={{ alignItems: "start" }}>
                      <OpponentForm
                        sameTimeControl={sameTimeControl}
                        opponent={player1Settings}
                        setOpponent={setPlayer1Settings}
                        setOtherOpponent={setPlayer2Settings}
                      />
                      <Divider orientation="vertical" />
                      <OpponentForm
                        sameTimeControl={sameTimeControl}
                        opponent={player2Settings}
                        setOpponent={setPlayer2Settings}
                        setOtherOpponent={setPlayer1Settings}
                      />
                    </Group>
                  </Box>

                  <Paper withBorder p="xs" ref={openingBookRef}>
                    <Stack gap="xs">
                      <Checkbox
                        label={t("Board.Opponent.SameTimeControl")}
                        checked={sameTimeControl}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSameTimeControl(checked);
                          if (checked) {
                            setPlayer2Settings((prev) => ({
                              ...prev,
                              timeControl: player1Settings.timeControl,
                              timeUnit: player1Settings.timeUnit,
                              incrementUnit: player1Settings.incrementUnit,
                            }));
                          }
                        }}
                      />

                      <Divider variant="dashed" />

                      <Checkbox
                        label={t("Board.Opponent.EnableOpeningBook")}
                        checked={openingBookEnabled}
                        onChange={(e) => setOpeningBookEnabled(e.currentTarget.checked)}
                      />

                      {openingBookEnabled && (
                        <>
                          <FileInput
                            label={t(
                              "Board.Opponent.OpeningBookFile",
                              "Opening book (.pgn/.epd/.bin/.zip)",
                            )}
                            description={t("Import.PGN.ClickToSelect")}
                            filename={openingBookPath}
                            onClick={handleSelectOpeningBook}
                          />
                          {openingBookPath?.includes(".bin") && (
                            <NumberInput
                              label={t("Board.Opponent.PolyglotMaxPly", "Polyglot max plies")}
                              description={t(
                                "Board.Opponent.PolyglotMaxPlyDesc",
                                "Maximum number of plies from the starting position that the opening book will be used for.",
                              )}
                              min={1}
                              value={openingBookMaxPly}
                              onChange={(value) => {
                                if (typeof value === "number" && Number.isFinite(value)) {
                                  setOpeningBookMaxPly(Math.max(1, Math.trunc(value)));
                                }
                              }}
                            />
                          )}
                          <Text size="xs" c="dimmed">
                            {openingBookPath && !openingBookPath.toLowerCase().endsWith(".bin")
                              ? t(
                                  "Board.Opponent.OpeningBookPgnHint",
                                  "A random game line from the file is pre-played once at game start (the ply limit applies only to .bin Polyglot books).",
                                )
                              : t(
                                  "Board.Opponent.OpeningBookBinHint",
                                  "The engine picks weighted book moves on its turns up to the ply limit (.bin Polyglot format).",
                                )}
                          </Text>
                        </>
                      )}
                    </Stack>
                  </Paper>
                </Stack>
              </ScrollArea>

              <Divider pb="sm" />
              <Button
                onClick={startGame}
                fullWidth
                variant="filled"
                disabled={error !== null || starting}
              >
                {t("Board.Opponent.StartGame")}
              </Button>
            </Stack>
          ) : (
            <Stack h="100%" gap="sm" style={{ minHeight: 0 }}>
              <Tabs
                value={effectiveDetailsTab}
                onChange={(value) => setDetailsTab(value === "live" ? "live" : "moves")}
                keepMounted={false}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  minHeight: 0,
                  overflow: "hidden",
                }}
              >
                {gameState !== "gameOver" && (
                  <Tabs.List grow>
                    <Tabs.Tab value="moves">{t("Board.Tabs.Moves", "Moves")}</Tabs.Tab>
                    <Tabs.Tab value="live">{t("Board.Live.Analysis", "Live analysis")}</Tabs.Tab>
                  </Tabs.List>
                )}
                <Tabs.Panel value="moves" flex={1} style={{ minHeight: 0, overflow: "hidden" }}>
                  <Stack h="100%" gap="xs">
                    {infoOpen ? (
                      <Paper
                        withBorder
                        flex={1}
                        style={{ position: "relative", overflow: "hidden" }}
                      >
                        <Group h="100%" wrap="nowrap" align="stretch" gap={0}>
                          <ScrollArea type="never" py="md" mx="xs" style={{ flexShrink: 0 }}>
                            {movesControls}
                          </ScrollArea>
                          <Divider orientation="vertical" />
                          <ScrollArea flex={1} style={{ minWidth: 0 }}>
                            <Box p="md">
                              <GameInfo headers={headers} />
                            </Box>
                          </ScrollArea>
                        </Group>
                      </Paper>
                    ) : (
                      <GameNotation topBar moveGrades={moveGrades} controls={movesControls} />
                    )}
                    <MoveControls />
                  </Stack>
                </Tabs.Panel>
                <Tabs.Panel value="live" flex={1} style={{ minHeight: 0, overflow: "hidden" }}>
                  <Stack h="100%" gap={0} style={{ minHeight: 0 }}>
                    <Box px="sm" pt="sm" pb={4}>
                      <SegmentedControl
                        fullWidth
                        size="xs"
                        value={liveSource}
                        onChange={(value) => setLiveSource(value as LiveSource)}
                        data={[
                          { value: "stockfish", label: "Stockfish" },
                          { value: "database", label: "Database" },
                          { value: "auto", label: "Auto" },
                        ]}
                      />
                    </Box>
                    {liveSource === "auto" && (
                      <Group justify="space-between" px="sm" py={4} wrap="nowrap">
                        <Text size="xs" c="dimmed">
                          {autoUsesStockfish
                            ? "Auto · Stockfish"
                            : t("Board.Live.AutoDb", "Auto · Database ({{games}} games)", {
                                games: formatNumber(dbLiveData.playableTotal),
                              })}
                        </Text>
                        <Group gap={6} wrap="nowrap">
                          <Text size="xs" c="dimmed">
                            {t("Board.Live.MinGames", "Min.")}
                          </Text>
                          <NumberInput
                            size="xs"
                            w={72}
                            min={1}
                            value={autoMinGames}
                            onChange={(value) => {
                              if (typeof value === "number" && Number.isFinite(value)) {
                                setAutoMinGames(Math.max(1, Math.round(value)));
                              }
                            }}
                            aria-label="Minimum games for Auto database mode"
                          />
                        </Group>
                      </Group>
                    )}
                    <Box
                      flex={1}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        minHeight: 0,
                        overflow: "hidden",
                      }}
                    >
                      {liveSource === "database" ||
                      (liveSource === "auto" && !autoUsesStockfish) ? (
                        <DatabaseLivePanel data={dbLiveData} fen={currentNode.fen} />
                      ) : (
                        <ScrollArea h="100%" type="auto" offsetScrollbars scrollbarSize={8}>
                          <LiveAnalysisPanel
                            engine={stockfish?.name}
                            enabled={liveSource === "auto" ? true : liveEnabled}
                            disableToggle={liveSource === "auto"}
                            toggle={setLiveEnabled}
                            retry={() => setLiveRetry((attempt) => attempt + 1)}
                            error={live?.error}
                            lines={lines}
                            score={score}
                            terminal={!!finishedPosition}
                            san={currentNode.san}
                            grade={grade}
                          />
                        </ScrollArea>
                      )}
                    </Box>
                  </Stack>
                </Tabs.Panel>
              </Tabs>
              <Group grow wrap="nowrap">
                {gameState === "playing" &&
                  (isEngineVsEngine ? (
                    <Button
                      variant="default"
                      color="red"
                      onClick={handleAbort}
                      leftSection={<IconX />}
                    >
                      {t("Board.Abort", "Abort")}
                    </Button>
                  ) : (
                    <ResignHoldButton
                      label={t("Board.Resign", "Resign")}
                      holdHint={t("Board.HoldToResign", "Hold to resign")}
                      onConfirm={() => void handleResign()}
                    />
                  ))}
                {gameState === "gameOver" ? (
                  <>
                    <Button variant="filled" onClick={handleNewGame} leftSection={<IconPlus />}>
                      {t("Home.NewGame", "New Game")}
                    </Button>
                    <Button
                      variant="default"
                      onClick={() =>
                        setTabs((prev) =>
                          prev.map((tab) =>
                            tab.value === tabId ? { ...tab, type: "analysis" } : tab,
                          ),
                        )
                      }
                      leftSection={<IconZoomCheck size="1.1rem" />}
                    >
                      {t("Board.Action.AnalyzeGame", "Analyze game")}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant={stockfishLiveOn ? "filled" : "default"}
                    onClick={() => {
                      if (stockfishLiveOn) {
                        setLiveEnabled(false);
                      } else {
                        setLiveSource("stockfish");
                        setLiveEnabled(true);
                        setDetailsTab("live");
                      }
                    }}
                    leftSection={
                      stockfishLiveOn ? (
                        <IconPlayerStop size="1.1rem" />
                      ) : (
                        <IconChartLine size="1.1rem" />
                      )
                    }
                  >
                    {stockfishLiveOn
                      ? t("Board.Live.Stop", "Stop live")
                      : t("Board.Live.Analysis", "Live analysis")}
                  </Button>
                )}
              </Group>
            </Stack>
          )}
        </Paper>
      </BoardPanePortal>
    </>
  );
}

export default BoardGame;
