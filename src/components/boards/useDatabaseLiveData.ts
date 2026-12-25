import { useTranslation } from "react-i18next";
import { atomWithStorage } from "jotai/utils";
import { useAtom, useAtomValue } from "jotai";
import { useDebouncedValue } from "@mantine/hooks";
import useSWR from "swr";
import useSWRImmutable from "swr/immutable";
import { getDatabases } from "@/utils/db";
import {
    fetchOpening,
    type DBType,
    type LocalOptions,
} from "@/components/panels/database/DatabasePanel";
import {
    lichessOptionsAtom,
    masterOptionsAtom,
    referenceDbAtom,
    sessionsAtom,
} from "@/state/atoms";

export type LiveDbSource = "local" | "lch_master" | "lch_all";

const liveDbSourceAtom = atomWithStorage<LiveDbSource>("live-analysis-db-source", "local");
const liveDbPathAtom = atomWithStorage<string | null>("live-analysis-db-path", null);

export function useDatabaseLiveData(enabled: boolean, fen: string, tabId: string) {
    const { t } = useTranslation();
    const [source, setSource] = useAtom(liveDbSourceAtom);
    const [savedLocalPath, setSavedLocalPath] = useAtom(liveDbPathAtom);
    const referenceDb = useAtomValue(referenceDbAtom);
    const masterOptions = useAtomValue(masterOptionsAtom);
    const lichessOptions = useAtomValue(lichessOptionsAtom);
    const sessions = useAtomValue(sessionsAtom);

    const { data: databases } = useSWRImmutable(enabled ? "databases" : null, () => getDatabases());
    const localDbs = (databases ?? []).filter((d) => d.type === "success");

    const savedValid =
        savedLocalPath && localDbs.some((db) => db.file === savedLocalPath) ? savedLocalPath : null;
    const effectiveLocalPath =
        savedValid ?? referenceDb ?? localDbs[0]?.file ?? savedLocalPath ?? null;

    const explorerToken = sessions.find((s) => s.lichess?.accessToken)?.lichess?.accessToken;
    const missingExplorerToken = source !== "local" && !explorerToken;
    const noLocalDatabase =
        source === "local" &&
        Array.isArray(databases) &&
        localDbs.length === 0 &&
        !effectiveLocalPath;

    const [debouncedFen] = useDebouncedValue(fen, 150);

    const localOptions: LocalOptions = {
        path: effectiveLocalPath,
        position: { fen: debouncedFen, type_: "exact" },
    };

    const dbType: DBType = (() => {
        switch (source) {
            case "local":
                return { type: "local", options: localOptions };
            case "lch_master":
                return {
                    type: "lch_master",
                    options: masterOptions,
                    fen: debouncedFen,
                    token: explorerToken ?? "",
                };
            case "lch_all":
                return {
                    type: "lch_all",
                    options: lichessOptions,
                    fen: debouncedFen,
                    token: explorerToken ?? "",
                };
        }
    })();

    const canQuery =
        enabled &&
        Boolean(debouncedFen) &&
        !missingExplorerToken &&
        !noLocalDatabase &&
        (source !== "local" || Boolean(effectiveLocalPath));

    const {
        data: openingData,
        isLoading,
        isValidating,
        error,
    } = useSWR(canQuery ? dbType : null, (d: DBType) => fetchOpening(d, tabId), {
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
        keepPreviousData: true,
    });

    const openings = openingData?.openings ?? [];
    const playableTotal = openings
        .filter((o) => o.move !== "*" && o.move !== "Total")
        .reduce((sum, o) => sum + o.total, 0);

    const selectData = [
        ...(localDbs.length > 0
            ? [
                  {
                      group: t("Board.Database.Local"),
                      items: localDbs.map((d) => ({
                          value: `local:${d.file}`,
                          label: d.title || d.filename,
                      })),
                  },
              ]
            : []),
        {
            group: t("Import.Online"),
            items: [
                {
                    value: "lch_master",
                    label: t("Board.Database.LichessMaster"),
                },
                { value: "lch_all", label: t("Board.Database.LichessAll") },
            ],
        },
    ];

    const selectedValue =
        source === "local" ? (effectiveLocalPath ? `local:${effectiveLocalPath}` : null) : source;

    const onDbChange = (value: string | null) => {
        if (!value) return;
        if (value.startsWith("local:")) {
            setSource("local");
            setSavedLocalPath(value.slice("local:".length));
        } else if (value === "lch_master" || value === "lch_all") {
            setSource(value);
        }
    };

    return {
        source,
        openings,
        playableTotal,
        isLoading,
        loading: isLoading || isValidating,
        error,
        missingExplorerToken,
        noLocalDatabase,
        selectData,
        selectedValue,
        onDbChange,
    };
}
