import { useEffect, useState } from "react";
import { Button, Group, Image, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "@tanstack/react-router";
import { resolve } from "@tauri-apps/api/path";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { enginesAtom, stockfishOnboardingShownAtom } from "@/state/atoms";
import { getEnginesDir } from "@/utils/directories";
import { installRemoteEngine, useDefaultEngines } from "@/utils/engines";
import { usePlatform } from "@/utils/files";
import ProgressButton from "../common/ProgressButton";

const DOWNLOAD_ID = "stockfish_onboarding";

export default function StockfishOnboardingModal() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [shown, setShown] = useAtom(stockfishOnboardingShownAtom);
  const [, setEngines] = useAtom(enginesAtom);
  const { os } = usePlatform();
  const [opened, setOpened] = useState(false);
  const [inProgress, setInProgress] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (shown) return;
    let cancelled = false;
    const check = async () => {
      let hasStockfish = false;
      try {
        const enginesDir = await getEnginesDir();
        const raw = await readTextFile(await resolve(enginesDir, "engines.json"));
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          hasStockfish = list.some(
            (e) => e && e.type === "local" && /stockfish/i.test(`${e.name ?? ""} ${e.path ?? ""}`),
          );
        }
      } catch {
        // Missing or unreadable engines.json -> no local Stockfish recorded.
      }
      if (cancelled) return;
      if (hasStockfish) {
        setShown(true);
      } else {
        setOpened(true);
        setShown(true);
      }
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [shown, setShown]);

  const { defaultEngines } = useDefaultEngines(os, opened);
  const stockfish = (defaultEngines ?? []).find(
    (e) => /stockfish/i.test(e.name) && Boolean(e.downloadLink),
  );

  const close = () => {
    if (!inProgress) setOpened(false);
  };

  const handleDownload = async () => {
    if (!stockfish?.downloadLink) return;
    setInProgress(true);
    try {
      await installRemoteEngine(stockfish, DOWNLOAD_ID, setEngines);
      setInstalled(true);
      notifications.show({
        color: "green",
        message: t("Onboarding.StockfishSuccess", "Stockfish has been installed successfully."),
      });
    } catch (err) {
      notifications.show({
        color: "red",
        message: String(err),
      });
    } finally {
      setInProgress(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={t("Onboarding.StockfishTitle", "Recommended: Stockfish engine")}
      centered
      size="md"
    >
      <Stack gap="md">
        <Group wrap="nowrap" align="flex-start">
          <Image
            src="https://upload.wikimedia.org/wikipedia/commons/3/3a/NewLogoSF.png"
            w={48}
            h={48}
            fit="contain"
            alt="Stockfish"
          />
          <Text size="sm">
            {t(
              "Onboarding.StockfishBody",
              "Built-in features such as Live analysis and automatic move grading use the official Stockfish engine. It is free and recommended for the full experience.",
            )}
          </Text>
        </Group>
        {installed ? (
          <Group justify="flex-end">
            <Button onClick={() => setOpened(false)}>{t("Common.Close", "Close")}</Button>
          </Group>
        ) : (
          <Stack gap="sm">
            {stockfish ? (
              <ProgressButton
                id={DOWNLOAD_ID}
                initInstalled={installed}
                inProgress={inProgress}
                setInProgress={setInProgress}
                labels={{
                  completed: t("Common.Installed", "Installed"),
                  action: t("Onboarding.DownloadStockfish", "Download Stockfish"),
                  inProgress: t("Common.Downloading", "Downloading"),
                  finalizing: t("Common.Extracting", "Extracting"),
                }}
                onClick={() => void handleDownload()}
              />
            ) : (
              <Button
                variant="filled"
                onClick={() => void openUrl("https://stockfishchess.org/download/")}
              >
                {t("Onboarding.OpenOfficialSite", "Open official Stockfish download page")}
              </Button>
            )}
            <Group justify="space-between">
              <Button variant="subtle" onClick={close} disabled={inProgress}>
                {t("Onboarding.Later", "Later")}
              </Button>
              <Button
                variant="default"
                disabled={inProgress}
                onClick={() => {
                  setOpened(false);
                  void navigate({ to: "/engines" });
                }}
              >
                {t("Onboarding.OpenEngines", "Open Engines page")}
              </Button>
            </Group>
          </Stack>
        )}
      </Stack>
    </Modal>
  );
}
