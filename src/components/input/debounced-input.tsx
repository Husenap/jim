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
  // Last value committed via onBlur, so a prop echo of our own commit
  // does not reset the field.
  const [lastCommitted, setLastCommitted] = useState(value ?? defaultValue);
  // Prop value seen while focused; applied on blur instead.
  const [deferredValue, setDeferredValue] = useState<string | undefined>(
    undefined,
  );
  const [isFocused, setIsFocused] = useState(false);

  // Adjust local state during render when the `value` prop changes, instead
  // of syncing it in an effect. Never overwrite in-progress typing: sync
  // only when the field is not focused; while focused, defer to blur.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (!isFocused && value !== lastCommitted) {
      setInputValue(value);
    } else if (isFocused) {
      setDeferredValue(value);
    }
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
        setIsFocused(true);
        if (!isReadOnly && autoSelect) ref.current?.setSelectionRange(0, -1);
        onFocus?.();
      }}
      onBlur={() => {
        setIsFocused(false);
        if (deferredValue !== undefined && deferredValue !== inputValue) {
          // The prop changed while typing: apply it now that the field
          // is unfocused, instead of committing the stale local value.
          setDeferredValue(undefined);
          setLastCommitted(deferredValue);
          setInputValue(deferredValue);
        } else if (inputValue !== value) {
          setDeferredValue(undefined);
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
            setLastCommitted(next);
            onValueChange(next);
          }
        }
        onBlur?.();
      }}
    />
  );
}
