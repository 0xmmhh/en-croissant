import { Alert, Box, Group, Select, Stack, Text } from "@mantine/core";
import { IconCloud, IconDatabase } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import OpeningsTable from "@/components/panels/database/OpeningsTable";
import { formatNumber } from "@/utils/format";
import type { useDatabaseLiveData } from "./useDatabaseLiveData";

export default function DatabaseLivePanel({
  data,
  fen,
}: {
  data: ReturnType<typeof useDatabaseLiveData>;
  fen: string;
}) {
  const { t } = useTranslation();

  return (
    <Box
      h="100%"
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <Stack gap="xs" px="sm" pt="xs" pb="xs" style={{ flexShrink: 0 }}>
        <Group wrap="nowrap" gap="xs">
          <Select
            flex={1}
            size="sm"
            data={data.selectData}
            value={data.selectedValue}
            onChange={data.onDbChange}
            allowDeselect={false}
            placeholder={t("Board.Database.SelectReference")}
            aria-label={t("Board.Database.SelectReference")}
            leftSection={
              data.source === "local" ? <IconDatabase size="1rem" /> : <IconCloud size="1rem" />
            }
          />
        </Group>
        <Text size="xs" c="dimmed">
          {data.loading && data.openings.length === 0
            ? t("Common.Loading", "Loading…")
            : t("Board.Database.Matches", {
                matches: formatNumber(data.playableTotal),
              })}
        </Text>
        {data.missingExplorerToken && (
          <Alert color="yellow" variant="light" py={6} px="xs">
            <Text size="xs">
              {t(
                "Board.Live.DbNeedToken",
                "Lichess token is missing. Choose a local database or log in on the Accounts page.",
              )}
            </Text>
          </Alert>
        )}
        {data.noLocalDatabase && (
          <Alert color="gray" variant="light" py={6} px="xs">
            <Text size="xs">
              {t(
                "Board.Live.DbNoLocal",
                "No local database found. Add one on the Databases page or choose Lichess.",
              )}
            </Text>
          </Alert>
        )}
        {Boolean(data.error) && !data.missingExplorerToken && (
          <Text size="xs" c="red">
            {t("Board.Live.DbError", "Could not load statistics from database.")}
          </Text>
        )}
      </Stack>
      <Box
        flex={1}
        style={{
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <OpeningsTable
          openings={data.openings}
          loading={data.loading}
          fen={fen}
          readOnly
          emptyState={t("Board.Live.DbEmpty", "No games in this database for this position.")}
        />
      </Box>
    </Box>
  );
}
