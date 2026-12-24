import { Badge, Button, Group, Paper, Progress, Stack, Switch, Text } from "@mantine/core";
import { type TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BestMoves, Score } from "@/bindings";
import { ANNOTATION_ICONS } from "@/utils/annotation";
import type { LiveMoveGrade } from "@/utils/liveMoveGrade";
import { formatScore } from "@/utils/score";

export function liveGradeLabel(grade: LiveMoveGrade, t: TFunction) {
  switch (grade) {
    case "best":
      return t("Board.Live.Best", "Best move");
    case "great":
      return t("Board.Live.Great", "Great move");
    case "good":
      return t("Board.Live.Good", "Good move");
    case "inaccuracy":
      return t("Board.Live.Inaccuracy", "Inaccuracy");
    case "mistake":
      return t("Board.Live.Mistake", "Mistake");
    case "blunder":
      return t("Board.Live.Blunder", "Blunder");
  }
}

export const liveGradeSymbols: Record<LiveMoveGrade, string> = {
  best: "✓",
  great: "!!",
  good: "!",
  inaccuracy: "?!",
  mistake: "?",
  blunder: "??",
};

export const liveGradeIcons: Record<LiveMoveGrade, string> = {
  best: "/annotations/best.svg",
  great: ANNOTATION_ICONS["!!"]!,
  good: ANNOTATION_ICONS["!"]!,
  inaccuracy: ANNOTATION_ICONS["?!"]!,
  mistake: ANNOTATION_ICONS["?"]!,
  blunder: ANNOTATION_ICONS["??"]!,
};

export default function LiveAnalysisPanel({
  engine,
  enabled,
  toggle,
  retry,
  error,
  lines,
  score,
  terminal,
  san,
  grade,
}: {
  engine?: string;
  enabled: boolean;
  toggle: (enabled: boolean) => void;
  retry: () => void;
  error?: string | null;
  lines?: BestMoves[];
  score: Score | null;
  terminal: boolean;
  san?: string | null;
  grade?: { label: string; symbol?: string; icon?: string };
}) {
  const { t } = useTranslation();
  const [showAllLines, setShowAllLines] = useState(false);
  const [white, draw, black] = score?.wdl ?? [0, 0, 0];
  const visibleLines = showAllLines ? lines : lines?.slice(0, 2);

  return (
    <Stack gap="sm" p="sm">
      <Group justify="space-between">
        <Text fw={600} size="sm">
          {engine ?? "Stockfish"}
        </Text>
        <Switch
          checked={enabled && !!engine}
          disabled={!engine}
          aria-label={t("Board.Live.Analysis", "Live analysis")}
          onChange={(event) => toggle(event.currentTarget.checked)}
          size="sm"
        />
      </Group>
      {!engine ? (
        <Text c="dimmed" size="sm">
          {t("Board.Live.Install", "Install Stockfish from Engines to analyze local games.")}
        </Text>
      ) : !enabled ? (
        <Text c="dimmed" size="sm">
          {t("Board.Live.Off", "Live analysis is off.")}
        </Text>
      ) : error ? (
        <Stack gap="xs">
          <Text size="sm" role="alert">
            {t("Board.Live.Failed", "Stockfish could not analyze this position.")}
          </Text>
          <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
            {error}
          </Text>
          <Button size="compact-sm" variant="default" w="fit-content" onClick={retry}>
            {t("Board.Live.Retry", "Retry")}
          </Button>
        </Stack>
      ) : !score ? (
        <Text size="sm" c="dimmed" role="status">
          {lines === undefined
            ? t("Board.Live.Calculating", "Analyzing position…")
            : t("Board.Live.NoScore", "No evaluation for this position.")}
        </Text>
      ) : (
        <>
          <Paper withBorder p="sm" radius="md">
            <Stack gap="xs">
              <Group justify="space-between" align="baseline">
                <Text fw={700} size="xl" ff="monospace">
                  {terminal && score.value.type === "mate"
                    ? t("Board.Live.Checkmate", "Checkmate")
                    : formatScore(score.value)}
                </Text>
                {lines?.[0] && (
                  <Text c="dimmed" size="xs">
                    {t("Board.Live.Depth", "Depth {{depth}}", { depth: lines[0].depth })}
                  </Text>
                )}
              </Group>
              {san && grade && (
                <Group gap="xs">
                  <Text ff="monospace" size="sm">
                    {san}
                  </Text>
                  <Badge
                    variant="light"
                    color="zinc"
                    leftSection={
                      grade.icon ? (
                        <img
                          src={grade.icon}
                          alt=""
                          width={16}
                          height={16}
                          style={{ display: "block" }}
                        />
                      ) : undefined
                    }
                  >
                    {grade.icon ? grade.label : `${grade.symbol ?? ""} ${grade.label}`}
                  </Badge>
                </Group>
              )}
              {score.wdl && (
                <>
                  <Progress.Root
                    size="xs"
                    aria-label={t("Board.Live.Wdl", "Win, draw and loss estimates")}
                  >
                    <Progress.Section value={white / 10} color="gray.0" />
                    <Progress.Section value={draw / 10} color="gray.5" />
                    <Progress.Section value={black / 10} color="dark.3" />
                  </Progress.Root>
                  <Group justify="space-between" gap={4}>
                    <Text c="dimmed" size="xs">
                      {t("Board.Live.White", "White {{percent}}%", {
                        percent: white / 10,
                      })}
                    </Text>
                    <Text c="dimmed" size="xs">
                      {t("Board.Live.Draw", "Draw {{percent}}%", {
                        percent: draw / 10,
                      })}
                    </Text>
                    <Text c="dimmed" size="xs">
                      {t("Board.Live.Black", "Black {{percent}}%", {
                        percent: black / 10,
                      })}
                    </Text>
                  </Group>
                </>
              )}
            </Stack>
          </Paper>
          {visibleLines?.map((line) => (
            <Paper key={line.multipv} withBorder p="xs" radius="sm">
              <Group gap="sm" wrap="nowrap" align="baseline">
                <Text ff="monospace" size="sm" fw={600} miw="3.5rem">
                  {formatScore(line.score.value)}
                </Text>
                <Text ff="monospace" size="sm">
                  {line.sanMoves.slice(0, 8).join(" ")}
                </Text>
              </Group>
            </Paper>
          ))}
          {lines && lines.length > 2 && (
            <Button
              size="compact-xs"
              variant="subtle"
              w="fit-content"
              onClick={() => setShowAllLines((value) => !value)}
            >
              {showAllLines
                ? t("Board.Live.ShowFewer", "Show fewer lines")
                : t("Board.Live.ShowMore", "Show {{count}} more lines", {
                    count: lines.length - 2,
                  })}
            </Button>
          )}
        </>
      )}
    </Stack>
  );
}
