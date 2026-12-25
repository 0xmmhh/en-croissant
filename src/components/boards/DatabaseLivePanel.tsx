import { Alert, Group, Select, Stack, Text } from "@mantine/core";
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
    <Stack gap="xs" p="sm">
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
        {t("Board.Database.Matches", {
          matches: formatNumber(data.playableTotal),
        })}
      </Text>
      {data.missingExplorerToken && (
        <Alert color="yellow" variant="light" p="xs">
          <Text size="xs">
            {t(
              "Board.Live.DbNeedToken",
              "Lichess token is missing. Choose a local database or log in on the Accounts page.",
            )}
          </Text>
        </Alert>
      )}
      {data.noLocalDatabase && (
        <Alert color="gray" variant="light" p="xs">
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
      <OpeningsTable openings={data.openings} loading={data.isLoading} fen={fen} readOnly />
    </Stack>
  );
}
