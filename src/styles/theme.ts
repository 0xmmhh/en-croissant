import { createTheme, defaultVariantColorsResolver } from "@mantine/core";

export const theme = createTheme({
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontFamilyMonospace: 'ui-monospace, "SF Mono", Menlo, monospace',
    primaryColor: "zinc",
    defaultRadius: "sm",
    radius: { xs: "0.25rem", sm: "0.4375rem", md: "0.625rem", lg: "0.75rem", xl: "1rem" },
    fontSizes: { xs: "0.75rem", sm: "0.8125rem", md: "0.875rem", lg: "1rem", xl: "1.125rem" },
    headings: {
        fontWeight: "600",
        sizes: {
            h1: { fontSize: "1.5rem", lineHeight: "1.25" },
            h2: { fontSize: "1.375rem" },
            h3: { fontSize: "1.125rem" },
            h4: { fontSize: "1rem" },
        },
    },
    colors: {
        dark: [
            "#fafafa",
            "#d4d4d8",
            "#a1a1aa",
            "#52525b",
            "#27272a",
            "#202023",
            "#111113",
            "#09090b",
            "#070709",
            "#030304",
        ],
        gray: [
            "#fafafa",
            "#f4f4f5",
            "#e4e4e7",
            "#d4d4d8",
            "#a1a1aa",
            "#85858e",
            "#71717a",
            "#52525b",
            "#3f3f46",
            "#27272a",
        ],
        zinc: [
            "#fafafa",
            "#f4f4f5",
            "#e4e4e7",
            "#d4d4d8",
            "#a1a1aa",
            "#71717a",
            "#52525b",
            "#3f3f46",
            "#27272a",
            "#18181b",
        ],
    },
    variantColorResolver(input) {
        const defaults = defaultVariantColorsResolver(input);
        if ((input.color ?? input.theme.primaryColor) !== "zinc") return defaults;
        if (input.variant === "filled") {
            return {
                ...defaults,
                background: "var(--ui-primary)",
                hover: "var(--ui-primary-hover)",
                color: "var(--ui-on-primary)",
            };
        }
        if (input.variant === "light") {
            return {
                ...defaults,
                background: "var(--ui-muted)",
                hover: "var(--ui-border)",
                color: "var(--mantine-color-text)",
            };
        }
        return defaults;
    },
});
