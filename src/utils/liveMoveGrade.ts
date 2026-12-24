import type { Color } from "chessops";
import type { BestMoves, Score } from "@/bindings";
import { getWinChance, normalizeScore } from "./score";

export type LiveMoveGrade = "best" | "great" | "good" | "inaccuracy" | "mistake" | "blunder";

const winChance = (score: Score, color: Color) => getWinChance(normalizeScore(score.value, color));

export function gradeLiveMove(
    candidates: BestMoves[],
    after: Score,
    move: string,
    color: Color,
): LiveMoveGrade | undefined {
    const [best, alternative] = candidates;
    if (!best) return undefined;

    const before = winChance(best.score, color);
    if (best.uciMoves[0] === move) {
        return alternative && before - winChance(alternative.score, color) > 10 ? "great" : "best";
    }

    const loss = before - winChance(after, color);
    if (loss > 20) return "blunder";
    if (loss > 10) return "mistake";
    if (loss > 5) return "inaccuracy";
    return "good";
}
