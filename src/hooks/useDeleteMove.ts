import { useAtomValue } from "jotai";
import { useCallback, useContext } from "react";
import { TreeStateContext } from "@/components/common/TreeStateContext";
import { currentGameIdAtom, currentGameStateAtom, currentTabAtom } from "@/state/atoms";
import { takeBackGameMove } from "@/utils/takeBackGameMove";

export function useDeleteMove() {
    const store = useContext(TreeStateContext)!;
    const tab = useAtomValue(currentTabAtom);
    const gameState = useAtomValue(currentGameStateAtom);
    const gameId = useAtomValue(currentGameIdAtom);

    return useCallback(
        async (path?: number[]) => {
            const movePath = path ?? store.getState().position;
            if (movePath.length === 0) return;

            if (tab?.type === "play" && gameState === "playing") {
                if (!gameId || movePath.some((index) => index !== 0)) return;
                if (!(await takeBackGameMove(gameId, movePath.length - 1))) return;
            }

            store.getState().deleteMove(movePath);
        },
        [store, tab?.type, gameState, gameId],
    );
}
