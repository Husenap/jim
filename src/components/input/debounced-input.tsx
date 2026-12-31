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
    autoComplete,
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
  // Whether the user typed after the deferred prop arrived. If so, the
  // in-progress typing wins on blur instead of being discarded.
  const [editedAfterDeferral, setEditedAfterDeferral] = useState(false);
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
      setEditedAfterDeferral(false);
    }
  }

  return (
    <InputField
      {...rest}
      ref={ref}
      autoComplete={autoComplete ?? "off"}
      isReadOnly={isReadOnly}
      numberOnly={numberOnly}
      value={inputValue}
      onValueChange={(v) => {
        if (deferredValue !== undefined) setEditedAfterDeferral(true);
        setInputValue(v);
      }}
      onFocus={() => {
        setIsFocused(true);
        if (!isReadOnly && autoSelect) ref.current?.setSelectionRange(0, -1);
        onFocus?.();
      }}
      onBlur={() => {
        setIsFocused(false);
        if (
          deferredValue !== undefined &&
          deferredValue !== inputValue &&
          !editedAfterDeferral
        ) {
          // The prop changed while typing and the user did not type
          // afterwards: apply it now that the field is unfocused,
          // instead of committing the stale local value.
          setDeferredValue(undefined);
          setEditedAfterDeferral(false);
          setLastCommitted(deferredValue);
          setInputValue(deferredValue);
        } else if (inputValue !== value) {
          // Local typing wins: either no prop change was deferred, or
          // the user typed after the deferred prop arrived.
          setDeferredValue(undefined);
          setEditedAfterDeferral(false);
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
        } else if (deferredValue !== undefined) {
          // Local value already equals the deferred prop: just clear
          // the stale deferral.
          setDeferredValue(undefined);
          setEditedAfterDeferral(false);
        }
        onBlur?.();
      }}
    />
  );
}
