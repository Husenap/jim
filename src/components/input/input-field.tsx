import { Description, Input, Label, TextArea, TextField } from "@heroui/react";
import { useControlledState } from "@react-stately/utils";
import { Ref, useCallback } from "react";

export interface InputFieldProps {
  label?: string;
  description?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  numberOnly?: boolean;
  allowDecimals?: boolean;
  autoSelect?: boolean;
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
    // Accepted for call-site compatibility; intentionally not forwarded
    // (v3 Input/TextArea do not take it, and it would leak to the DOM).
    autoSelect: _autoSelect,
    // Kept out of the spread: `type` is meaningless on a <textarea>, and the
    // Input branch below hardcodes type="search" by design.
    type: _type,
    ...otherProps
  } = props;
  void _autoSelect;
  void _type;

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
      v = v.replaceAll(/[^\d,.]/g, "");
      if (allowDecimals) {
        v = v.replaceAll(",", ".");
        if (v.replaceAll(/[^,.]/g, "").length > 1) {
          v = v.slice(0, -1);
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
      rows={minRows ?? 1}
    />
  ) : (
    <Input
      {...otherProps}
      variant="secondary"
      ref={ref as Ref<HTMLInputElement>}
      type="search"
      autoComplete={autoComplete ?? "off"}
      value={inputValue}
      onChange={onChangeHandler}
      onFocus={onFocus}
      onBlur={onBlur}
      readOnly={isReadOnly}
      disabled={isDisabled}
    />
  );

  if (label) {
    return (
      <TextField isDisabled={isDisabled}>
        <Label>{label}</Label>
        {description ? <Description>{description}</Description> : null}
        {input}
      </TextField>
    );
  }
  return input;
}
