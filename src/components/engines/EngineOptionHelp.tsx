import { ActionIcon, Popover, Stack, Text } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { type TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { UciOptionConfig } from "@/bindings";

function describeOption(name: string, t: TFunction) {
  switch (name.toLowerCase()) {
    case "debug log file":
      return t(
        "Engines.Options.DebugLog",
        "Writes the messages exchanged with the engine to a log file. Leave it empty to disable logging.",
      );
    case "numapolicy":
      return t(
        "Engines.Options.Numa",
        "Controls how Stockfish distributes search threads across CPU and memory groups. Auto uses the detected hardware topology.",
      );
    case "threads":
      return t("Engines.Options.Threads", "Number of CPU threads used for the search.");
    case "hash":
      return t(
        "Engines.Options.Hash",
        "Memory in megabytes used to cache positions the engine has already searched.",
      );
    case "multipv":
      return t(
        "Engines.Options.MultiPV",
        "Number of candidate lines shown for each position. More lines reduce the time the engine can spend on each line.",
      );
    case "skill level":
      return t(
        "Engines.Options.Skill",
        "Reduces playing strength by sometimes choosing a weaker move. A higher number plays stronger.",
      );
    case "move overhead":
      return t(
        "Engines.Options.MoveOverhead",
        "Time in milliseconds the engine reserves on the clock for sending and processing its move.",
      );
    case "nodestime":
      return t(
        "Engines.Options.NodesTime",
        "Uses searched positions as the time budget. The value is nodes per millisecond of clock time. Zero uses elapsed time.",
      );
    case "ponder":
      return t(
        "Engines.Options.Ponder",
        "Lets the engine keep calculating while the opponent is thinking.",
      );
    case "uci_chess960":
      return t(
        "Engines.Options.Chess960",
        "Enables Chess960 rules for the engine. En Croissant sets it from the game variant.",
      );
    case "uci_limitstrength":
      return t(
        "Engines.Options.LimitStrength",
        "Makes the engine target the playing strength specified by UCI_Elo.",
      );
    case "uci_elo":
      return t(
        "Engines.Options.Elo",
        "Approximate playing strength when UCI_LimitStrength is enabled.",
      );
    case "uci_showwdl":
      return t(
        "Engines.Options.ShowWDL",
        "Includes estimated win, draw and loss chances in the analysis output.",
      );
    case "syzygypath":
      return t(
        "Engines.Options.SyzygyPath",
        "Folders containing Syzygy endgame tables. These tables provide solved results for positions with few pieces.",
      );
    case "syzygyprobedepth":
      return t(
        "Engines.Options.SyzygyDepth",
        "Minimum remaining search depth at which the engine checks the endgame tables.",
      );
    case "syzygyprobelimit":
      return t(
        "Engines.Options.SyzygyLimit",
        "Maximum number of pieces in a position the engine looks up in the endgame tables.",
      );
    case "syzygy50moverule":
      return t(
        "Engines.Options.SyzygyRule",
        "Applies the fifty-move rule when using the endgame tables.",
      );
    case "evalfile":
    case "evalfilesmall":
      return t(
        "Engines.Options.EvalFile",
        "File containing the neural network the engine uses to evaluate positions.",
      );
    default:
      return t(
        "Engines.Options.Unknown",
        "This setting is specific to the engine. See its documentation for what it changes.",
      );
  }
}

export function EngineOptionHelp({
  option,
}: {
  option: Exclude<UciOptionConfig, { type: "button" }>;
}) {
  const { t } = useTranslation();
  const { name, default: defaultValue } = option.value;

  return (
    <Popover width={280} position="bottom" withArrow shadow="md" returnFocus>
      <Popover.Target>
        <ActionIcon size="xs" aria-label={t("Engines.Options.Help", "About {{name}}", { name })}>
          <IconInfoCircle size="0.875rem" />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap={6}>
          <Text size="sm" fw={600}>
            {name}
          </Text>
          <Text size="sm">{describeOption(name, t)}</Text>
          {defaultValue !== null && defaultValue !== "" && (
            <Text size="xs" c="dimmed">
              {t("Engines.Options.Default", "Default: {{value}}", { value: String(defaultValue) })}
            </Text>
          )}
          {option.type === "spin" && option.value.min !== null && option.value.max !== null && (
            <Text size="xs" c="dimmed">
              {t("Engines.Options.Range", "Range: {{min}}–{{max}}", {
                min: String(option.value.min),
                max: String(option.value.max),
              })}
            </Text>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
