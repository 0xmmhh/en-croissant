import { beforeEach, expect, it, vi } from "vitest";
import { takeBackGameMove } from "./takeBackGameMove";

const { show, request } = vi.hoisted(() => ({
    show: vi.fn<(notification: { message: string }) => void>(),
    request: vi.fn<(id: string, ply: number | null) => Promise<unknown>>(),
}));
vi.mock("@mantine/notifications", () => ({ notifications: { show } }));
vi.mock("@/bindings", () => ({ commands: { takeBackGameMove: request } }));

beforeEach(() => vi.resetAllMocks());

it("reports a rejected takeback once and allows a retry", async () => {
    request.mockResolvedValueOnce({ status: "error", error: "No moves found" });
    expect(await takeBackGameMove("game", null)).toBe(false);
    expect(request).toHaveBeenCalledWith("game", null);
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: "No moves found" }));
    request.mockResolvedValueOnce({ status: "ok", data: {} });
    expect(await takeBackGameMove("game", null)).toBe(true);
    expect(show).toHaveBeenCalledOnce();
});

it("blocks local deletion when the command throws", async () => {
    request.mockRejectedValueOnce(new Error("Game not found"));
    expect(await takeBackGameMove("game", 0)).toBe(false);
    expect(request).toHaveBeenCalledWith("game", 0);
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: "Game not found" }));
});
