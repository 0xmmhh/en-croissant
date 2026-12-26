import { ask } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";

let pending: Promise<boolean> | undefined;

// Share the check and install prompt between startup and the menu.
export function checkForUpdates() {
    pending ??= checkForkRelease().finally(() => {
        pending = undefined;
    });
    return pending;
}

async function checkForkRelease() {
    const update = await check({ timeout: 15000 });
    if (!update) return false;

    try {
        const install = await ask(
            `Install En Croissant ${update.version} from 0xmmhh/en-croissant?`,
            {
                title: "New fork version available",
            },
        );
        if (install) {
            await update.downloadAndInstall();
            await relaunch();
        }
        return true;
    } finally {
        await update.close();
    }
}
