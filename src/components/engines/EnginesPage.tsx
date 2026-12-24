import {
  ActionIcon,
  Button,
  Center,
  Divider,
  FileInput,
  Group,
  Modal,
  NumberInput,
  Paper,
  ScrollArea,
  Select,
  SimpleGrid,
  Switch,
  Textarea,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  Tooltip,
} from "@mantine/core";
import { useToggle } from "@mantine/hooks";
import {
  IconCloud,
  IconCopy,
  IconCpu,
  IconFolder,
  IconPhotoPlus,
  IconPlus,
} from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { platform } from "@tauri-apps/plugin-os";
import { open } from "@tauri-apps/plugin-dialog";
import { useAtom } from "jotai";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import useSWRImmutable from "swr/immutable";
import { commands } from "@/bindings";
import { Route } from "@/routes/engines";
import { enginesAtom } from "@/state/atoms";
import {
  type Engine,
  parseEngineJson,
  type LocalEngine,
  requiredEngineSettings,
} from "@/utils/engines";
import { unwrap } from "@/utils/unwrap";
import PageSearch from "../common/PageSearch";
import ConfirmModal from "../common/ConfirmModal";
import GenericCard from "../common/GenericCard";
import GoModeInput from "../common/GoModeInput";
import LocalImage from "../common/LocalImage";
import OpenFolderButton from "../common/OpenFolderButton";
import LinesSlider from "../panels/analysis/LinesSlider";
import AddEngine from "./AddEngine";
import { EngineOptionHelp } from "./EngineOptionHelp";

export default function EnginesPage() {
  const { t } = useTranslation();

  const [engines, setEngines] = useAtom(enginesAtom);
  const enginesList = useMemo(() => engines ?? [], [engines]);
  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState("");
  const { selected } = Route.useSearch();
  const navigate = useNavigate();
  const setSelected = (v: number | null) => {
    navigate({ to: "/engines", search: { selected: v ?? undefined } });
  };

  const selectedEngine = selected !== undefined ? enginesList[selected] : null;
  const filteredEngines = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const indexedEngines = enginesList.map((item, index) => ({ item, index }));

    if (!normalizedSearch) {
      return indexedEngines;
    }

    return indexedEngines.filter(({ item }) => {
      const values = [
        item.name,
        item.id,
        item.type,
        item.type === "local" ? item.path : "",
        item.type === "local" ? (item.version ?? "") : "",
        item.type === "local" && item.elo ? item.elo.toString() : "",
      ];

      return values.some((value) => value.toLowerCase().includes(normalizedSearch));
    });
  }, [enginesList, search]);
  const hasSearch = search.trim().length > 0;
  const hasEngines = enginesList.length > 0;

  return (
    <Stack h="100%">
      <AddEngine opened={opened} setOpened={setOpened} />
      <Group align="center" gap="xs" px="md" pt="md">
        <Title fz="1.25rem" fw={600}>
          {t("Engines.Title")}
        </Title>
        <OpenFolderButton base="Engines" folder="engines" />
      </Group>
      <Group grow flex={1} style={{ overflow: "hidden" }} align="start" px="md" pb="md">
        <Paper withBorder radius="md" h="100%">
          <Stack gap={0} h="100%" style={{ overflow: "hidden" }}>
            <Group p="xs" gap="xs" wrap="nowrap">
              <PageSearch value={search} onChange={setSearch} />
              <Tooltip label={t("Common.AddNew")}>
                <ActionIcon variant="default" size={36} onClick={() => setOpened(true)}>
                  <IconPlus size="1rem" />
                </ActionIcon>
              </Tooltip>
            </Group>
            <Divider />
            <ScrollArea flex={1}>
              <SimpleGrid cols={{ base: 1, md: 2 }} spacing={{ base: "md", md: "sm" }} p="xs">
                {filteredEngines.map(({ item, index }) => {
                  const stats =
                    item.type === "local"
                      ? [
                          {
                            label: "ELO",
                            value: item.elo ? item.elo.toString() : "??",
                          },
                        ]
                      : [{ label: "Type", value: "Cloud" }];
                  if (item.type === "local" && item.version) {
                    stats.push({
                      label: t("Common.Version"),
                      value: item.version,
                    });
                  }
                  return (
                    <GenericCard
                      id={index}
                      key={item.id}
                      isSelected={selected === index}
                      setSelected={setSelected}
                      error={undefined}
                      Header={<EngineName engine={item} />}
                      stats={stats}
                    />
                  );
                })}
              </SimpleGrid>
            </ScrollArea>
            {filteredEngines.length === 0 && (
              <Center h="100%">
                <Stack align="center" gap="sm">
                  <ThemeIcon size={64} radius="100%" variant="light" color="gray">
                    <IconCpu size={32} />
                  </ThemeIcon>
                  <Text c="dimmed" fw={500} ta="center">
                    {hasSearch ? t("Common.NoResults") : t("Engines.Empty.NoInstalled")}
                  </Text>
                  {!hasSearch && !hasEngines && (
                    <Text c="dimmed" size="sm" ta="center">
                      {t("Engines.Empty.AddHint")}
                    </Text>
                  )}
                </Stack>
              </Center>
            )}
          </Stack>
        </Paper>
        {!selectedEngine || selected === undefined ? (
          <Paper withBorder radius="md" p="md" h="100%">
            <Center h="100%">
              <Stack align="center" gap="sm">
                <ThemeIcon size={80} radius="100%" variant="light" color="gray">
                  <IconCpu size={40} />
                </ThemeIcon>
                <Text c="dimmed" fw={500} size="lg">
                  {t("Engines.Settings.NoEngine")}
                </Text>
              </Stack>
            </Center>
          </Paper>
        ) : (
          <Paper withBorder radius="md" p="md" h="100%">
            {selectedEngine.type === "local" ? (
              <EngineSettings selected={selected} setSelected={setSelected} />
            ) : (
              <Stack>
                <Divider variant="dashed" label={t("Common.GeneralSettings")} />

                <TextInput
                  w="50%"
                  label={t("Common.Name")}
                  value={selectedEngine.name}
                  onChange={(e) => {
                    setEngines(async (prev) => {
                      const copy = [...(await prev)];
                      copy[selected].name = e.currentTarget.value;
                      return copy;
                    });
                  }}
                />

                <Divider variant="dashed" label={t("Engines.Settings.AdvancedSettings")} />
                <Stack w="50%">
                  <Text fw="bold">{t("Engines.Settings.NumOfLines")}</Text>
                  <LinesSlider
                    value={
                      Number(
                        selectedEngine.settings?.find((setting) => setting.name === "MultiPV")
                          ?.value,
                      ) || 1
                    }
                    setValue={(v) => {
                      setEngines(async (prev) => {
                        const copy = [...(await prev)];
                        const setting = copy[selected].settings?.find(
                          (setting) => setting.name === "MultiPV",
                        );
                        if (setting) {
                          setting.value = v;
                        } else {
                          copy[selected].settings?.push({
                            name: "MultiPV",
                            value: v,
                          });
                        }
                        return copy;
                      });
                    }}
                  />
                </Stack>

                <Group justify="right">
                  <Button
                    color="red"
                    onClick={() => {
                      setEngines(async (prev) => {
                        const copy = [...(await prev)];
                        copy.splice(selected, 1);
                        return copy;
                      });
                      setSelected(null);
                    }}
                  >
                    {t("Common.Remove")}
                  </Button>
                </Group>
              </Stack>
            )}
          </Paper>
        )}
      </Group>
    </Stack>
  );
}

function EngineSettings({
  selected,
  setSelected,
}: {
  selected: number;
  setSelected: (v: number | null) => void;
}) {
  const { t } = useTranslation();

  const [engines, setEngines] = useAtom(enginesAtom);
  const engine = engines![selected] as LocalEngine;
  const { data: options } = useSWRImmutable(["engine-config", engine.path], async ([, path]) => {
    return unwrap(await commands.getEngineConfig(path));
  });

  function setEngine(newEngine: LocalEngine) {
    setEngines(async (prev) => {
      const copy = [...(await prev)];
      copy[selected] = newEngine;
      return copy;
    });
  }

  useEffect(() => {
    if (options) {
      const settings = [...(engine.settings || [])];
      const missing = requiredEngineSettings.filter(
        (field) => !settings.find((setting) => setting.name === field),
      );
      for (const field of requiredEngineSettings) {
        if (!settings.find((setting) => setting.name === field)) {
          const option = options.options.find((option) => option.value.name === field);
          if (option && option.type !== "button") {
            settings.push({
              name: field,
              value: option.value.default as string | number | boolean | null,
            });
          }
        }
      }
      if (missing.length > 0) {
        setEngine({ ...engine, settings });
      }
    }
  }, [options]);

  const editableOptions = options?.options.filter((option) => option.type !== "button") ?? [];

  function optionValue(name: string) {
    return engine.settings?.find((setting) => setting.name === name)?.value;
  }

  function changeImage() {
    open({
      title: "Select image",
    }).then((res) => {
      if (typeof res === "string") {
        setEngine({ ...engine, image: res });
      }
    });
  }

  function setSetting(
    name: string,
    value: string | number | boolean | null,
    def: string | number | boolean | null,
  ) {
    const settings = engine.settings ?? [];
    if (value === def && !requiredEngineSettings.includes(name)) {
      setEngine({ ...engine, settings: settings.filter((setting) => setting.name !== name) });
      return;
    }
    const updatedSetting = { name, value };
    const exists = settings.some((setting) => setting.name === name);
    setEngine({
      ...engine,
      settings: exists
        ? settings.map((setting) => (setting.name === name ? updatedSetting : setting))
        : [...settings, updatedSetting],
    });
  }

  const [deleteModal, toggleDeleteModal] = useToggle();
  const [jsonModal, toggleJSONModal] = useToggle();
  const syzygyPathSeparator = platform() === "windows" ? ";" : ":";

  return (
    <ScrollArea h="100%" offsetScrollbars>
      <Stack>
        <Divider variant="dashed" label={t("Common.GeneralSettings")} />
        <Group grow align="start" wrap="nowrap">
          <Stack>
            <Group wrap="nowrap" w="100%">
              <TextInput
                flex={1}
                label={t("Common.Name")}
                value={engine.name}
                onChange={(e) => setEngine({ ...engine, name: e.currentTarget.value })}
              />
              <TextInput
                label={t("Common.Version")}
                w="5rem"
                value={engine.version}
                placeholder="?"
                onChange={(e) => setEngine({ ...engine, version: e.currentTarget.value })}
              />
            </Group>
            <Group grow>
              <NumberInput
                label="ELO"
                value={engine.elo || undefined}
                min={0}
                placeholder={t("Common.Unknown")}
                onChange={(v) =>
                  setEngine({
                    ...engine,
                    elo: typeof v === "number" ? v : undefined,
                  })
                }
              />
            </Group>
          </Stack>
          <Center>
            {engine.image ? (
              <Paper withBorder style={{ cursor: "pointer" }} onClick={changeImage}>
                <LocalImage
                  src={engine.image}
                  alt={engine.name}
                  mah="10rem"
                  maw="100%"
                  fit="contain"
                />
              </Paper>
            ) : (
              <ActionIcon
                size="10rem"
                variant="subtle"
                styles={{
                  root: {
                    border: "1px dashed",
                  },
                }}
                onClick={changeImage}
              >
                <IconPhotoPlus size="2.5rem" />
              </ActionIcon>
            )}
          </Center>
        </Group>
        <Divider variant="dashed" label={t("Engines.Settings.SearchSettings")} />
        <GoModeInput
          goMode={engine.go || null}
          setGoMode={(v) => setEngine({ ...engine, go: v })}
        />

        <Divider variant="dashed" label={t("Engines.Settings.AdvancedSettings")} />
        <SimpleGrid type="container" cols={{ base: 1, "24rem": 2 }}>
          {editableOptions
            .filter((option) => option.type !== "check")
            .map((option) => {
              const field = option.value;
              const configured = optionValue(field.name);
              return (
                <Stack key={field.name} gap={4}>
                  <Group gap={4} wrap="wrap">
                    <Text size="sm" fw={500} style={{ overflowWrap: "anywhere" }}>
                      {field.name}
                    </Text>
                    <EngineOptionHelp option={option} />
                  </Group>
                  {option.type === "spin" ? (
                    <NumberInput
                      aria-label={field.name}
                      min={option.value.min === null ? undefined : Number(option.value.min)}
                      max={option.value.max === null ? undefined : Number(option.value.max)}
                      value={Number(configured === undefined ? field.default : configured)}
                      onChange={(value) => setSetting(field.name, value, Number(field.default))}
                    />
                  ) : option.type === "combo" ? (
                    <Select
                      aria-label={field.name}
                      data={option.value.var}
                      value={String(
                        configured === undefined ? (field.default ?? "") : (configured ?? ""),
                      )}
                      onChange={(value) => setSetting(field.name, value, option.value.default)}
                    />
                  ) : (
                    <EngineStringOption
                      name={field.name}
                      value={String(
                        configured === undefined
                          ? (option.value.default ?? "")
                          : (configured ?? ""),
                      )}
                      pathSeparator={syzygyPathSeparator}
                      onChange={(value) => setSetting(field.name, value, option.value.default)}
                    />
                  )}
                </Stack>
              );
            })}
        </SimpleGrid>
        <SimpleGrid type="container" cols={{ base: 1, "24rem": 2 }}>
          {editableOptions
            .filter((option) => option.type === "check")
            .map((option) => {
              const { name, default: defaultValue } = option.value;
              return (
                <Group key={name} gap={4} wrap="wrap">
                  <Switch
                    label={name}
                    size="sm"
                    checked={Boolean(optionValue(name) ?? defaultValue)}
                    disabled={name === "UCI_Chess960"}
                    onChange={(event) =>
                      setSetting(name, event.currentTarget.checked, defaultValue)
                    }
                  />
                  <EngineOptionHelp option={option} />
                </Group>
              );
            })}
        </SimpleGrid>

        <Group justify="end">
          <Button variant="default" onClick={() => toggleJSONModal(true)}>
            {t("Engines.Settings.EditJSON")}
          </Button>
          <Button
            variant="default"
            onClick={() =>
              setEngine({
                ...engine,
                settings: options?.options
                  .filter((option) => requiredEngineSettings.includes(option.value.name))
                  .filter((option) => option.type !== "button")
                  .map((option) => ({
                    name: option.value.name,
                    value: option.value.default as string | number | boolean | null,
                  })),
              })
            }
          >
            {t("Engines.Settings.Reset")}
          </Button>
          <Button
            leftSection={<IconCopy size="1rem" />}
            variant="default"
            onClick={() => {
              const duplicatedEngine: LocalEngine = {
                ...engine,
                id: crypto.randomUUID(),
                name: `${engine.name} (Copy)`,
                settings: engine.settings?.map((setting) => ({ ...setting })),
              };
              setEngines(async (prev) => {
                const copy = [...(await prev)];
                copy.splice(selected + 1, 0, duplicatedEngine);
                return copy;
              });
              setSelected(selected + 1);
            }}
          >
            {t("Common.Duplicate")}
          </Button>
          <Button variant="default" onClick={() => toggleDeleteModal()}>
            {t("Common.Remove")}
          </Button>
        </Group>
        <ConfirmModal
          title={t("Engines.Remove.Title")}
          description={t("Engines.Remove.Message")}
          opened={deleteModal}
          onClose={toggleDeleteModal}
          onConfirm={() => {
            setEngines(async (prev) => (await prev).filter((e) => e.id !== engine.id));
            setSelected(null);
            toggleDeleteModal();
          }}
          confirmLabel={t("Common.Remove")}
        />
      </Stack>
      {jsonModal && (
        <JSONModal
          key={engine.id}
          onClose={() => toggleJSONModal(false)}
          engine={engine}
          setEngine={(v) =>
            setEngines(async (prev) => {
              const copy = [...(await prev)];
              const hasDuplicateId = copy.some(
                (engine, index) => index !== selected && engine.id === v.id,
              );
              copy[selected] = hasDuplicateId ? { ...v, id: crypto.randomUUID() } : v;
              return copy;
            })
          }
        />
      )}
    </ScrollArea>
  );
}

function EngineStringOption({
  name,
  value,
  pathSeparator,
  onChange,
}: {
  name: string;
  value: string;
  pathSeparator: string;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation();

  if (name.toLowerCase() === "syzygypath") {
    return (
      <Group gap="xs" wrap="nowrap">
        <TextInput
          style={{ flex: "1 1 0", minWidth: 0 }}
          aria-label={name}
          placeholder={`/path/to/tb${pathSeparator}/path/to/tb2`}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <ActionIcon
          size="input-sm"
          variant="default"
          aria-label={t("Common.Open")}
          onClick={async () => {
            const selected = await open({ multiple: true, directory: true });
            if (selected) onChange([selected].flat().join(pathSeparator));
          }}
        >
          <IconFolder size="1rem" />
        </ActionIcon>
      </Group>
    );
  }
  if (name.toLowerCase().includes("file")) {
    return (
      <FileInput
        aria-label={name}
        clearable
        value={value ? new File([], value) : null}
        onClick={async () => {
          const selected = await open({ multiple: false });
          if (typeof selected === "string") onChange(selected);
        }}
        onChange={(file) => {
          if (file === null) onChange(null);
        }}
      />
    );
  }
  return (
    <TextInput
      aria-label={name}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}

function JSONModal({
  onClose,
  engine,
  setEngine,
}: {
  onClose: () => void;
  engine: Engine;
  setEngine: (value: Engine) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(() => JSON.stringify(engine, null, 2));
  const [error, setError] = useState<string | null>(null);
  const title = t("Engines.Settings.EditJSON");

  function formatJSON() {
    try {
      setValue(JSON.stringify(JSON.parse(value), null, 2));
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <Modal opened onClose={onClose} title={title} size="xl" centered>
      <Stack gap="sm">
        <Textarea
          aria-label={title}
          value={value}
          onChange={(event) => {
            setValue(event.currentTarget.value);
            setError(null);
          }}
          error={error}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          styles={{
            input: {
              height: "min(55dvh, 36rem)",
              resize: "vertical",
              maxHeight: "60dvh",
              fontFamily: "var(--mantine-font-family-monospace)",
              lineHeight: 1.6,
              tabSize: 2,
            },
          }}
        />
        <Group justify="space-between">
          <Button variant="default" onClick={formatJSON}>
            {t("Engines.Settings.FormatJSON", "Format JSON")}
          </Button>
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>
              {t("Common.Cancel")}
            </Button>
            <Button
              onClick={() => {
                const result = parseEngineJson(value);
                if ("error" in result) {
                  setError(result.error);
                  return;
                }
                setEngine(result.engine);
                onClose();
              }}
            >
              {t("Common.Save")}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}

function EngineName({ engine }: { engine: Engine }) {
  const { data: fileExists, isLoading } = useSWRImmutable(
    ["file-exists", engine.type === "local" ? engine.path : null],
    async ([, path]) => {
      if (path === null) return false;
      if (engine.type !== "local") return true;
      const res = await commands.fileExists(path);
      return res.status === "ok";
    },
  );

  const hasError = engine.type === "local" && !isLoading && !fileExists;

  return (
    <Group wrap="nowrap">
      {engine.image ? (
        <LocalImage src={engine.image} alt={engine.name} h="2.5rem" fit="contain" flex={0} />
      ) : engine.type !== "local" ? (
        <IconCloud size="2.5rem" />
      ) : (
        <IconCpu size="2.5rem" />
      )}
      <Stack gap={0}>
        <Text fw="bold" lineClamp={1} c={hasError ? "red" : undefined}>
          {engine.name} {hasError ? "(file missing)" : ""}
        </Text>
        <Text size="xs" c="dimmed" style={{ wordWrap: "break-word" }} lineClamp={1}>
          {engine.type === "local" ? engine.path.split(/\/|\\/).slice(-1)[0] : engine.url}
        </Text>
      </Stack>
    </Group>
  );
}
