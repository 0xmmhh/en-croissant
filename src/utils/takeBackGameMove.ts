import { notifications } from "@mantine/notifications";
import { commands } from "@/bindings";

export async function takeBackGameMove(gameId: string, ply: number | null): Promise<boolean> {
    try {
        const result = await commands.takeBackGameMove(gameId, ply);
        if (result.status === "ok") return true;
        throw new Error(result.error);
    } catch (cause) {
        notifications.show({
            title: "Could not take back the move",
            message: cause instanceof Error ? cause.message : String(cause),
            color: "red",
        });
        return false;
    }
}
