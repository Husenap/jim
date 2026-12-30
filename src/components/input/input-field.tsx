import {
  Description,
  FieldError,
  Input,
  InputGroup,
  Label,
  TextArea,
  TextField,
} from "@heroui/react";
import { useControlledState } from "@react-stately/utils";
import { Ref, ReactNode, useCallback } from "react";

export interface InputFieldProps {
  label?: string;
  description?: string;
  /** Trailing adornment (e.g. a unit) rendered via InputGroup.Suffix;
   * single-line inputs only. */
  suffix?: ReactNode;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  numberOnly?: boolean;
  allowDecimals?: boolean;
  /** With numberOnly, keep a leading `-` so negatives can be shown
   * and flagged invalid instead of silently becoming positive. */
  allowNegative?: boolean;
  isInvalid?: boolean;
  errorMessage?: string;
  isMultiLine?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  className?: string;
  name?: string;
  minRows?: number;
  "aria-label"?: string;
  ref?: Ref<HTMLInputElement | HTMLTextAreaElement>;
}

export default function InputField(props: InputFieldProps) {
  const {
    onValueChange = () => {},
    numberOnly,
    allowDecimals,
    allowNegative,
    isInvalid,
    errorMessage,
    value,
    defaultValue,
    isMultiLine,
    label,
    description,
    onFocus,
    onBlur,
    ref,
    minRows,
    isReadOnly,
    isDisabled,
    autoComplete,
    suffix,
    // Kept out of the spread: `type` is meaningless on a <textarea>.
    // Single-line inputs default to `type="text"` (textbox role) — only
    // callers that pass `type="search"` get the searchbox role. Numeric
    // keyboards come from `inputMode` (derived below), not from `type`.
    type,
    ...otherProps
  } = props;
  const inputMode = numberOnly
    ? allowDecimals
      ? "decimal"
      : "numeric"
    : undefined;

  const handleValueChange = useCallback(
    (v: string | undefined) => {
      onValueChange(v ?? "");
    },
    [onValueChange],
  );
  const [inputValue, setInputValue] = useControlledState<string | undefined>(
    value,
    defaultValue ?? "",
    handleValueChange,
  );

  const onChangeHandler = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    let v = e.target.value;
    if (numberOnly) {
      v = v.replaceAll(allowNegative ? /[^\d,.\-]/g : /[^\d,.]/g, "");
      if (allowNegative) {
        // Only a leading minus is meaningful; drop any later ones.
        let seenFirst = false;
        v = [...v]
          .filter((ch) => {
            if (ch === "-") {
              if (seenFirst) return false;
              seenFirst = true;
              return true;
            }
            seenFirst = true;
            return true;
          })
          .join("");
      }
      if (allowDecimals) {
        v = v.replaceAll(",", ".");
        if (v.replaceAll(/[^,.]/g, "").length > 1) {
          // Keep only the first separator, dropping every later one so a
          // paste like "1.2.3.4" still sanitizes; digits are all retained,
          // so further typing works.
          const firstSep = v.indexOf(".");
          v =
            v.slice(0, firstSep + 1) +
            v.slice(firstSep + 1).replaceAll(".", "");
        }
      } else {
        v = v.replaceAll(/[,.]/g, "");
      }
    }
    setInputValue(v);
  };

  // RAC Input/TextArea take no isDisabled of their own: the labelled path
  // also passes it to TextField (below), and both branches set the native
  // `disabled` attribute, which is what disables unlabelled inputs.
  // v2's default field variant was flat (grey fill); v3's default is a
  // bordered white field, so restore the grey fill via `secondary`.
  const input = isMultiLine ? (
    <TextArea
      {...otherProps}
      variant="secondary"
      ref={ref as Ref<HTMLTextAreaElement>}
      autoComplete={autoComplete ?? "off"}
      value={inputValue}
      onChange={onChangeHandler}
      onFocus={onFocus}
      onBlur={onBlur}
      readOnly={isReadOnly}
      disabled={isDisabled}
      inputMode={inputMode}
      rows={minRows ?? 1}
    />
  ) : suffix ? (
    <InputGroup variant="secondary">
      <InputGroup.Input
        {...otherProps}
        ref={ref as Ref<HTMLInputElement>}
        type={numberOnly ? "text" : (type ?? "text")}
        inputMode={inputMode}
        autoComplete={autoComplete ?? "off"}
        value={inputValue}
        onChange={onChangeHandler}
        onFocus={onFocus}
        onBlur={onBlur}
        readOnly={isReadOnly}
        disabled={isDisabled}
      />
      <InputGroup.Suffix>{suffix}</InputGroup.Suffix>
    </InputGroup>
  ) : (
    <Input
      {...otherProps}
      variant="secondary"
      ref={ref as Ref<HTMLInputElement>}
      type={numberOnly ? "text" : (type ?? "text")}
      inputMode={inputMode}
      autoComplete={autoComplete ?? "off"}
      value={inputValue}
      onChange={onChangeHandler}
      onFocus={onFocus}
      onBlur={onBlur}
      readOnly={isReadOnly}
      disabled={isDisabled}
    />
  );

  // Always render the same <TextField> wrapper: switching between a bare
  // <Input> and a <TextField> when `isInvalid` toggles remounts the input,
  // dropping focus (and the mobile keyboard). With a stable wrapper the
  // input keeps its DOM node and only `isInvalid`/`FieldError` change.
  return (
    <TextField isDisabled={isDisabled} isInvalid={isInvalid}>
      {label ? <Label>{label}</Label> : null}
      {label && description ? <Description>{description}</Description> : null}
      {input}
      {isInvalid && errorMessage ? (
        <FieldError>{errorMessage}</FieldError>
      ) : null}
    </TextField>
  );
}
