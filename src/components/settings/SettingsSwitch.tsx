import { Switch } from "@mantine/core";
import { type PrimitiveAtom, useAtom } from "jotai";
import { createContext, useContext } from "react";

export const SettingName = createContext<string | undefined>(undefined);

export default function SettingsSwitch({ atom }: { atom: PrimitiveAtom<boolean> }) {
  const label = useContext(SettingName);
  const [checked, setChecked] = useAtom(atom);
  return (
    <Switch
      aria-label={label}
      size="sm"
      checked={checked}
      onChange={(event) => setChecked(event.currentTarget.checked)}
    />
  );
}
