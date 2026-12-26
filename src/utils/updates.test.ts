import { beforeEach, expect, it, vi } from "vitest";
import { checkForUpdates } from "./updates";

type Release = {
    version: string;
    downloadAndInstall: () => Promise<void>;
    close: () => Promise<void>;
};

const { check, ask, relaunch } = vi.hoisted(() => ({
    check: vi.fn<() => Promise<Release | null>>(),
    ask: vi.fn<() => Promise<boolean>>(),
    relaunch: vi.fn<() => Promise<void>>(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check }));

beforeEach(() => vi.resetAllMocks());

it("shares an update prompt and closes a declined update", async () => {
    const update = {
        version: "1.0.0",
        downloadAndInstall: vi.fn<() => Promise<void>>(),
        close: vi.fn<() => Promise<void>>(),
    };
    check.mockResolvedValue(update);
    ask.mockResolvedValue(false);
    await Promise.all([checkForUpdates(), checkForUpdates()]);
    expect(check).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(update.downloadAndInstall).not.toHaveBeenCalled();
    expect(relaunch).not.toHaveBeenCalled();
    expect(update.close).toHaveBeenCalledOnce();
});

it("allows retry after failure and relaunches only after installation", async () => {
    const update = {
        version: "1.0.0",
        downloadAndInstall: vi.fn<() => Promise<void>>(),
        close: vi.fn<() => Promise<void>>(),
    };
    check
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(null)
        .mockResolvedValue(update);
    await expect(checkForUpdates()).rejects.toThrow("offline");
    expect(await checkForUpdates()).toBe(false);
    ask.mockResolvedValue(true);
    update.downloadAndInstall.mockRejectedValueOnce(new Error("failed"));
    await expect(checkForUpdates()).rejects.toThrow("failed");
    expect(relaunch).not.toHaveBeenCalled();
    expect(await checkForUpdates()).toBe(true);
    expect(relaunch).toHaveBeenCalledOnce();
});
