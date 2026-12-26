import { INITIAL_FEN } from "chessops/fen";
import { expect, it } from "vitest";
import { getAnalysisPosition, swapMove } from "./chessops";

it("keeps the original line for analysis and switches sides for threats", () => {
    const moves = ["e2e4"];
    const normal = getAnalysisPosition(INITIAL_FEN, moves, false);
    expect(normal.searchingFen).toBe(INITIAL_FEN);
    expect(normal.searchingMoves).toEqual(moves);
    expect(normal.finalFen).toContain("4P3");
    const threat = getAnalysisPosition(INITIAL_FEN, moves, true);
    expect(threat.searchingFen).toBe(swapMove(normal.finalFen!));
    expect(threat.searchingMoves).toEqual([]);
});

it("disables threats in check and detects mate", () => {
    const moves = ["f2f3", "e7e5", "g2g4", "d8h4"];
    const mate = getAnalysisPosition(INITIAL_FEN, moves, true);
    expect(mate.isCheck).toBe(true);
    expect(mate.isGameOver).toBe(true);
    expect(mate.effectiveThreat).toBe(false);
    expect(mate.searchingMoves).toEqual(moves);
});

it("stops replay at malformed UCI and preserves position errors", () => {
    const line = getAnalysisPosition(INITIAL_FEN, ["bad", "e2e4"], false);
    expect(line.finalFen).toBe(INITIAL_FEN);
    expect(getAnalysisPosition("invalid", [], false).error).not.toBeNull();
});
