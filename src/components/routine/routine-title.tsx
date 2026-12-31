import { useRoutineContext } from "@/components/routine/routine-context";
import { FieldError, Input, TextField } from "@heroui/react";

export default function RoutineTitle() {
  const { title, setTitle, errors } = useRoutineContext();

  return (
    <TextField
      aria-label="Routine title"
      name="title"
      value={title}
      onChange={setTitle}
      isInvalid={"title" in errors}
    >
      <Input variant="secondary" placeholder="Routine title…" />
      {"title" in errors && <FieldError>{errors["title"]}</FieldError>}
    </TextField>
  );
}
