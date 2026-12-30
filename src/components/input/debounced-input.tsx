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
    numberOnly,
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
      numberOnly={numberOnly}
      value={inputValue}
      onValueChange={setInputValue}
      onFocus={() => {
        if (!isReadOnly && autoSelect) ref.current?.setSelectionRange(0, -1);
        onFocus?.();
      }}
      onBlur={() => {
        if (inputValue !== value) {
          const next = inputValue ?? "";
          // A non-finite parse (e.g. a lone ".") is treated by the
          // parent as "no change", so committing it would strand the
          // junk in local state after blur; reset to the prop instead.
          if (
            numberOnly &&
            next.trim() !== "" &&
            !Number.isFinite(Number(next))
          ) {
            setInputValue(value ?? "");
          } else {
            onValueChange(next);
          }
        }
        onBlur?.();
      }}
    />
  );
}
