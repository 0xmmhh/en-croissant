import { Center, Paper, Stack, Text, ThemeIcon } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";

export default function DatabaseEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: Icon;
  title: string;
  description: string;
}) {
  return (
    <Paper withBorder h="100%" p="md">
      <Center h="100%">
        <Stack align="center" gap="xs" maw="22rem" ta="center">
          <ThemeIcon size={56} radius="100%" variant="light" color="gray">
            <Icon size="1.75rem" stroke={1.5} />
          </ThemeIcon>
          <Text fw={600} size="lg">
            {title}
          </Text>
          <Text c="dimmed" size="sm">
            {description}
          </Text>
        </Stack>
      </Center>
    </Paper>
  );
}
