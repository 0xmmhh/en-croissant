import { Input, type InputWrapperProps, Text } from "@mantine/core";

function FileInput({
  label,
  description,
  filename,
  onClick,
  withAsterisk,
  disabled,
  width,
  ...props
}: {
  label?: string;
  description?: string;
  filename: string | null;
  onClick: () => void;
  withAsterisk?: boolean;
  disabled?: boolean;
  width?: string | number;
} & Omit<InputWrapperProps, "children">) {
  return (
    <Input.Wrapper
      withAsterisk={withAsterisk}
      label={label}
      description={description}
      style={width !== undefined ? { width } : undefined}
      {...props}
    >
      <Input
        component="button"
        type="button"
        onClick={onClick}
        disabled={disabled}
        style={width !== undefined ? { width: "100%" } : undefined}
      >
        <Text lineClamp={1}>{filename}</Text>
      </Input>
    </Input.Wrapper>
  );
}

export default FileInput;
