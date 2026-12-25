import { Channel } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { commands, type BestMoves, type MoveAnalysis, type Score } from "@/bindings";
import type { TreeStore } from "@/state/store/tree";
import { getMainLine } from "@/utils/chess";
import { positionFromFen } from "@/utils/chessops";
import type { TreeNode } from "@/utils/treeReducer";

const LIVE_DEPTH = 12;
const LIVE_OPTIONS = [
    { name: "Threads", value: "1" },
    { name: "Hash", value: "32" },
    { name: "UCI_ShowWDL", value: "true" },
];

export function terminalScore(fen: string): Score | null {
    const [position] = positionFromFen(fen);
    if (!position?.isEnd()) return null;
    if (position.isCheckmate()) {
        const whiteWins = position.turn === "black";
        return {
            value: { type: "mate", value: whiteWins ? 1 : -1 },
            wdl: whiteWins ? [1000, 0, 0] : [0, 0, 1000],
        };
    }
    return { value: { type: "cp", value: 0 }, wdl: [0, 1000, 0] };
}

interface AnalysisSnapshot {
    fen: string;
    moves: string[];
    lines: Array<BestMoves[] | undefined>;
    error: string | null;
}

function sharedPlies(first: string[], second: string[]) {
    let ply = 0;
    while (ply < first.length && ply < second.length && first[ply] === second[ply]) {
        ply += 1;
    }
    return ply;
}

export function useLiveGameAnalysis(
    store: TreeStore,
    enginePath: string | undefined,
    enabled: boolean,
    gameId: string | null,
    retry: number,
    depth: number = LIVE_DEPTH,
) {
    const [result, setResult] = useState<AnalysisSnapshot>();

    useEffect(() => {
        if (!enabled || !enginePath || !gameId) {
            setResult(undefined);
            return;
        }

        const path = enginePath;
        let disposed = false;
        let activeJob: string | undefined;
        let snapshot: AnalysisSnapshot = { fen: "", moves: [], lines: [], error: null };

        function sync(root: TreeNode) {
            const moves = getMainLine(root);
            const keep = root.fen === snapshot.fen ? sharedPlies(snapshot.moves, moves) + 1 : 0;
            snapshot = { fen: root.fen, moves, lines: snapshot.lines.slice(0, keep), error: null };
            setResult(snapshot);
        }

        async function analyze() {
            if (disposed || activeJob || snapshot.error) return;
            const { fen, moves, lines } = snapshot;
            let startPly = 0;
            while (lines[startPly] !== undefined) startPly += 1;
            if (startPly > moves.length) return;

            const id = `live_${gameId}_${crypto.randomUUID()}`;
            activeJob = id;
            const channel = new Channel<[number, MoveAnalysis]>();
            channel.onmessage = ([ply, analysis]) => {
                if (disposed || snapshot.fen !== fen || ply > sharedPlies(moves, snapshot.moves))
                    return;

                const nextLines = snapshot.lines.slice();
                nextLines[ply] = analysis.best;
                snapshot = { ...snapshot, lines: nextLines };
                setResult(snapshot);
            };

            try {
                const response = await commands.analyzeGame(
                    id,
                    path,
                    { t: "Depth", c: depth },
                    {
                        fen,
                        moves,
                        startPly,
                        annotateNovelties: false,
                        referenceDb: null,
                        reversed: false,
                    },
                    LIVE_OPTIONS,
                    channel,
                );
                if (response.status === "error") throw new Error(response.error);
                if (disposed || snapshot.fen !== fen) return;

                // The engine skips terminal positions. Mark them complete so they aren't queued again.
                const endPly = sharedPlies(moves, snapshot.moves);
                const nextLines = snapshot.lines.slice();
                for (let ply = startPly; ply <= endPly; ply++) {
                    nextLines[ply] ??= [];
                }
                snapshot = { ...snapshot, lines: nextLines };
                setResult(snapshot);
            } catch (error) {
                if (!disposed) {
                    snapshot = { ...snapshot, error: String(error) };
                    setResult(snapshot);
                }
            } finally {
                activeJob = undefined;
                if (!disposed && !snapshot.error) void analyze();
            }
        }

        const unsubscribe = store.subscribe((state, previous) => {
            if (state.root === previous.root) return;
            sync(state.root);
            queueMicrotask(() => void analyze());
        });
        sync(store.getState().root);
        queueMicrotask(() => void analyze());

        return () => {
            disposed = true;
            unsubscribe();
            if (activeJob) void commands.cancelAnalysis(activeJob).catch(() => undefined);
        };
    }, [store, enginePath, enabled, gameId, retry, depth]);

    return result;
}
