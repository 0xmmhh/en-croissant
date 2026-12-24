import { CheckIcon, ColorSwatch, Group, Input, useMantineTheme } from "@mantine/core";
import { useAtom } from "jotai";
import { primaryColorAtom } from "@/state/atoms";

export default function ColorControl() {
  const [primaryColor, setPrimaryColor] = useAtom(primaryColorAtom);
  const theme = useMantineTheme();

  const colors = Object.keys(theme.colors).map((color) => (
    <ColorSwatch
      color={theme.colors[color][7]}
      component="button"
      aria-label={color}
      aria-pressed={primaryColor === color}
      key={color}
      onClick={() => setPrimaryColor(color)}
      radius="sm"
      style={{
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: theme.colors[color][2],
        flex: "1 0 calc(15% - 4px)",
      }}
    >
      {primaryColor === color && <CheckIcon width={12} height={12} />}
    </ColorSwatch>
  ));

  return (
    <Input.Wrapper labelElement="div">
      <Group gap={2}>{colors}</Group>
    </Input.Wrapper>
  );
}
