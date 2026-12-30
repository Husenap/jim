import InputField, { InputFieldProps } from "@/components/input/input-field";
import { useRef, useState } from "react";

interface DebouncedInputProps extends InputFieldProps {
  autoSelect?: boolean;
}
export default function DebouncedInput(props: DebouncedInputProps) {
  const {
    value,
    defaultValue,
    onValueChange = () => {},
    onFocus,
    onBlur,
    autoSelect,
    isReadOnly,
    ...rest
  } = props;
  const [inputValue, setInputValue] = useState(value ?? defaultValue);
  const ref = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  // Adjust local state during render when the `value` prop changes, instead
  // of syncing it in an effect. Preserves the overwrite-on-prop-change
  // behaviour, without a cascading render.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setInputValue(value);
  }

  return (
    <InputField
      {...rest}
      ref={ref}
      autoComplete="none"
      isReadOnly={isReadOnly}
      value={inputValue}
      onValueChange={setInputValue}
      onFocus={() => {
        if (!isReadOnly && autoSelect) ref.current?.setSelectionRange(0, -1);
        onFocus?.();
      }}
      onBlur={() => {
        if (inputValue !== value) {
          onValueChange(inputValue ?? "");
        }
        onBlur?.();
      }}
    />
  );
}
