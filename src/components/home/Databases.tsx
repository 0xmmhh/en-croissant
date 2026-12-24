import {
  Center,
  Loader,
  Paper,
  Progress,
  Select,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { IconDatabaseOff } from "@tabler/icons-react";
import { useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import useSWRImmutable from "swr/immutable";
import type { DatabaseInfo as PlainDatabaseInfo, PlayerGameInfo } from "@/bindings";
import { commands, events } from "@/bindings";
import { sessionsAtom } from "@/state/atoms";
import { activeDatabaseViewStore } from "@/state/store/database";
import { getDatabases } from "@/utils/db";
import type { Session } from "@/utils/session";
import { unwrap } from "@/utils/unwrap";
import { DatabaseViewStateContext } from "../databases/DatabaseViewStateContext";
import PersonalPlayerCard from "./PersonalCard";

type DatabaseInfo = PlainDatabaseInfo & {
  username?: string;
};

function getSessionUsername(session: Session): string {
  const username = session.lichess?.account.username || session.chessCom?.username;
  if (username === undefined) {
    throw new Error("Session does not have a username");
  }
  return username;
}

function isDatabaseFromSession(db: DatabaseInfo, sessions: Session[]) {
  const session = sessions.find((session) => db.filename.includes(getSessionUsername(session)));

  if (session !== undefined) {
    db.username = getSessionUsername(session);
  }
  return session !== undefined;
}

interface PersonalInfo {
  db: DatabaseInfo;
  info: PlayerGameInfo;
}

function Databases() {
  const { t } = useTranslation();
  const sessions = useAtomValue(sessionsAtom);

  const players = Array.from(
    new Set(sessions.map((s) => s.player || s.lichess?.username || s.chessCom?.username || "")),
  );
  const playerDbNames = players.map((name) => ({
    name,
    databases: sessions
      .filter(
        (s) => s.player === name || s.lichess?.username === name || s.chessCom?.username === name,
      )
      .map((s) =>
        s.chessCom ? `${s.chessCom.username} Chess.com` : `${s.lichess?.username} Lichess`,
      ),
  }));

  const [name, setName] = useState("");
  useEffect(() => {
    if (sessions.length > 0) {
      setName(sessions[0].player || getSessionUsername(sessions[0]));
    }
  }, [sessions]);

  const {
    data: databases,
    isLoading: isLoadingDatabases,
    error: databaseError,
  } = useSWRImmutable<DatabaseInfo[]>(
    sessions.length === 0 ? null : ["personalDatabases", sessions],
    async () => {
      const usernames = sessions.map(getSessionUsername);
      const dbs = (
        await getDatabases((filename) => usernames.some((username) => filename.includes(username)))
      ).filter((db) => db.type === "success");
      return dbs.filter((db) => isDatabaseFromSession(db, sessions));
    },
  );

  const {
    data: personalInfo,
    isLoading,
    error,
  } = useSWRImmutable<PersonalInfo[]>(
    databases && name ? ["personalInfo", name, databases] : null,
    async () => {
      const playerDbs = playerDbNames.find((p) => p.name === name)?.databases;
      if (!databases || !playerDbs) return [];
      const results = await Promise.allSettled(
        databases
          .filter((db) => playerDbs.includes((db.type === "success" && db.title) || ""))
          .map(async (db) => {
            const info = unwrap(await commands.getPlayersGameInfo(db.file, db.username!));
            return { db, info };
          }),
      );
      return results
        .filter((r) => r.status === "fulfilled")
        .map((r) => (r as PromiseFulfilledResult<PersonalInfo>).value);
    },
  );

  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const unlisten = events.databaseProgress.listen((e) => {
      setProgress(e.payload.progress);
    });

    return () => {
      unlisten.then((f) => f());
    };
  }, []);

  return (
    <>
      {(isLoadingDatabases || isLoading) && (
        <Paper
          h="100%"
          shadow="sm"
          p="md"
          withBorder
          style={{
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Center h="100%">
            <Stack w="100%" maw={400} align="center" gap="md">
              <ThemeIcon size={80} radius="100%" variant="light">
                <Loader type="bars" />
              </ThemeIcon>
              <Title order={3}>{t("Home.Databases.ProcessingGames")}</Title>
              <Progress w="100%" value={progress} animated striped size="md" radius="xl" />
              <Text fw="bold" fz="sm" c="dimmed">
                {Math.round(progress)}%
              </Text>
            </Stack>
          </Center>
        </Paper>
      )}
      {(databaseError || error) && (
        <Paper withBorder p="md" radius="md">
          <Text c="dimmed" size="sm" role="alert">
            {t("Home.Databases.ErrorLoading", { error: databaseError || error })}
          </Text>
        </Paper>
      )}
      {personalInfo &&
        (personalInfo.length === 0 ? (
          <Paper withBorder h="100%" radius="md" p="md">
            <Center h="100%">
              <Stack align="center" gap="sm" ta="center" w="100%" maw="23rem">
                <ThemeIcon size="2.5rem" radius="md" variant="light">
                  <IconDatabaseOff size="1.25rem" />
                </ThemeIcon>
                <Title order={3}>{t("Home.Databases.Empty.Title")}</Title>
                <Text c="dimmed" size="sm">
                  {t("Home.Databases.Empty.Description")}
                </Text>
                <Select
                  aria-label={t("Home.Databases.SelectPlayer", "Select player")}
                  value={name}
                  data={players}
                  onChange={(value) => setName(value || "")}
                  allowDeselect={false}
                  w="100%"
                  maw="16rem"
                  mt="xs"
                />
              </Stack>
            </Center>
          </Paper>
        ) : (
          <DatabaseViewStateContext.Provider value={activeDatabaseViewStore}>
            <PersonalPlayerCard
              name={name}
              setName={setName}
              info={{
                site_stats_data: personalInfo.flatMap((i) => i.info.site_stats_data),
              }}
              openingSources={personalInfo.map((i) => ({
                file: i.db.file,
                player: i.db.username || name,
              }))}
            />
          </DatabaseViewStateContext.Provider>
        ))}
    </>
  );
}

export default Databases;
