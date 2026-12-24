import { expect, test } from "vitest";
import type { BestMoves, Score } from "@/bindings";
import { gradeLiveMove } from "../liveMoveGrade";

function score(cp: number): Score {
    return { value: { type: "cp", value: cp }, wdl: null };
}

function candidate(move: string, cp: number): BestMoves {
    return {
        nodes: 100,
        depth: 12,
        score: score(cp),
        uciMoves: [move],
        sanMoves: [],
        multipv: 1,
        nps: 0,
    };
}

test("grades a dropped advantage from the perspective of the player who moved", () => {
    expect(gradeLiveMove([candidate("e2e4", 15)], score(-500), "f2f3", "white")).toBe("blunder");
    expect(gradeLiveMove([candidate("e7e5", -15)], score(500), "f7f6", "black")).toBe("blunder");
    expect(gradeLiveMove([candidate("e7e5", -15)], score(-100), "f7f6", "black")).toBe("good");
});

test("distinguishes a standout best move from one with a close alternative", () => {
    expect(
        gradeLiveMove(
            [candidate("e7e5", -150), candidate("c7c5", 20)],
            score(-150),
            "e7e5",
            "black",
        ),
    ).toBe("great");
    expect(
        gradeLiveMove([candidate("e7e5", -15), candidate("c7c5", 0)], score(-15), "e7e5", "black"),
    ).toBe("best");
    expect(gradeLiveMove([], score(-15), "e7e5", "black")).toBeUndefined();
});
