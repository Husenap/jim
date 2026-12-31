"use client";

import { api } from "@/convex/_generated/api";
import {
  Equipment,
  EquipmentValidator,
  ExerciseType,
  ExerciseTypeValidator,
  MuscleGroup,
  MuscleGroupValidator,
} from "@/convex/schema";
import {
  Accordion,
  Button,
  FieldError,
  Form,
  Input,
  Label,
  ListBox,
  Select,
  Slider,
  TextField,
  toast,
} from "@heroui/react";
import type { Key } from "@react-types/shared";
import { useMutation } from "convex/react";
import { Save } from "lucide-react";
import {
  Dispatch,
  FormEvent,
  SetStateAction,
  useCallback,
  useRef,
  useState,
} from "react";

// Select onChange payloads are not typed reliably: normalize
// `Key | Key[] | Set<Key> | null` (clear) into a Set.
function normalizeSelection<T>(keys: Key | Key[] | Set<Key> | null): Set<T> {
  return new Set(
    (keys instanceof Set
      ? Array.from(keys)
      : keys == null
        ? []
        : Array.isArray(keys)
          ? keys
          : [keys]) as T[],
  );
}

export default function CreateExerciseForm({
  onClose,
}: {
  onClose: () => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [equipment, setEquipment] = useState(new Set([] as Equipment[]));
  const [primaryMuscleGroup, setPrimaryMuscleGroup] = useState(
    new Set([] as MuscleGroup[]),
  );
  const [secondaryMuscleGroups, setSecondaryMuscleGroups] = useState(
    new Set([] as MuscleGroup[]),
  );
  const [exerciseType, setExerciseType] = useState(
    new Set([] as ExerciseType[]),
  );
  const [muscleGroupWeight, setMuscleGroupWeight] = useState<
    Partial<Record<MuscleGroup, number>>
  >({});
  const [bodyweightFactor, setBodyweightFactor] = useState(1.0);
  // Synchronous mirrors of the muscle-group selections, updated in the
  // selection handler itself. The render-time state can be stale when
  // changes batch before a re-render; the diff for default weights must
  // be computed against these, not against a captured render value.
  const primaryMuscleGroupRef = useRef(new Set([] as MuscleGroup[]));
  const secondaryMuscleGroupsRef = useRef(new Set([] as MuscleGroup[]));

  const filteredSecondaryMuscleGroups = MuscleGroupValidator.members.filter(
    (mg) => !primaryMuscleGroup.has(mg.value),
  );

  const allMuscleGroups = Array.from(
    primaryMuscleGroup.union(secondaryMuscleGroups),
  );

  const createExercise = useMutation(api.exercises.create);

  const onSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // `isRequired` alone accepts whitespace-only names; enforce a
    // non-empty trimmed name and store it trimmed.
    const trimmedName = name.trim();
    if (trimmedName === "") {
      setNameError("Exercise name is required — enter a name to continue");
      return;
    }
    setNameError(null);
    // ClearButton can empty a required Select's backing Set; never
    // pop()! on a possibly-empty Set.
    if (equipment.size === 0 || exerciseType.size === 0) {
      toast.danger("Select equipment and exercise type");
      return;
    }
    if (primaryMuscleGroup.size === 0) {
      toast.danger("Select a primary muscle group");
      return;
    }
    try {
      setIsSaving(true);

      const data = {
        name: trimmedName,
        equipment: Array.from(equipment).pop()!,
        muscleGroups: allMuscleGroups.map((mg) => ({
          muscleGroup: mg,
          weight: muscleGroupWeight[mg] ?? 0.5,
        })),
        exerciseType: Array.from(exerciseType).pop()!,
        bodyweightFactor,
      };

      await createExercise(data);
      onClose();
    } catch {
      toast.danger("Failed to create exercise");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectionChange = <T,>(
    setValues: Dispatch<SetStateAction<Set<T>>>,
  ) => {
    return (keys: Key | Key[] | Set<Key> | null) => {
      setValues(normalizeSelection<T>(keys));
    };
  };

  // Muscle-group selections need a default weight for newly added groups.
  // Diff against the ref mirror (updated synchronously in this handler),
  // not render-time state, so batched successive changes compute `added`
  // against the latest selection; weights/removals use functional
  // updaters so they compose against the latest state as well.
  const handlePrimaryMuscleGroupChange = useCallback(
    (keys: Key | Key[] | Set<Key> | null) => {
      const newSet = normalizeSelection<MuscleGroup>(keys);
      const added = newSet.difference(primaryMuscleGroupRef.current);
      primaryMuscleGroupRef.current = newSet;
      secondaryMuscleGroupsRef.current =
        secondaryMuscleGroupsRef.current.difference(newSet);
      setPrimaryMuscleGroup(newSet);
      setSecondaryMuscleGroups((prev) => prev.difference(newSet));
      if (added.size > 0) {
        setMuscleGroupWeight((prev) => ({
          ...prev,
          ...Object.fromEntries(
            Array.from(added).map((m) => [m, 1.0] as const),
          ),
        }));
      }
    },
    [],
  );

  const handleSecondaryMuscleGroupsChange = useCallback(
    (keys: Key | Key[] | Set<Key> | null) => {
      const newSet = normalizeSelection<MuscleGroup>(keys);
      const added = newSet.difference(secondaryMuscleGroupsRef.current);
      secondaryMuscleGroupsRef.current = newSet;
      setSecondaryMuscleGroups(newSet);
      if (added.size > 0) {
        setMuscleGroupWeight((prev) => ({
          ...prev,
          ...Object.fromEntries(
            Array.from(added).map((m) => [m, 0.5] as const),
          ),
        }));
      }
    },
    [],
  );

  return (
    <Form
      className="flex w-full flex-col gap-4"
      validationBehavior="native"
      onSubmit={onSave}
    >
      <TextField
        className="relative"
        name="name"
        isRequired
        isInvalid={nameError !== null}
      >
        <Label className="text-foreground pointer-events-none absolute top-1.5 left-3 z-10 text-xs font-normal">
          Exercise Name
        </Label>
        <Input
          className="pt-6 pb-2"
          variant="secondary"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameError(null);
          }}
          type="text"
          autoComplete="off"
        />
        {nameError !== null && <FieldError>{nameError}</FieldError>}
      </TextField>
      <Select
        className="relative"
        variant="secondary"
        name="equipment"
        isRequired
        selectionMode="single"
        placeholder="Select"
        value={Array.from(equipment)[0] ?? null}
        onChange={handleSelectionChange(setEquipment)}
      >
        <Label className="text-foreground pointer-events-none absolute top-1.5 left-3 z-10 text-xs font-normal">
          Equipment
        </Label>
        <Select.Trigger className="pt-6 pb-2">
          <Select.Value />
          <Select.ClearButton />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {EquipmentValidator.members.map((equipment) => (
              <ListBox.Item
                key={equipment.value}
                id={equipment.value}
                textValue={equipment.value}
              >
                {equipment.value}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

      <Select
        className="relative"
        variant="secondary"
        name="primaryMuscleGroup"
        isRequired
        selectionMode="single"
        placeholder="Select"
        value={Array.from(primaryMuscleGroup)[0] ?? null}
        onChange={handlePrimaryMuscleGroupChange}
      >
        <Label className="text-foreground pointer-events-none absolute top-1.5 left-3 z-10 text-xs font-normal">
          Primary Muscle Group
        </Label>
        <Select.Trigger className="pt-6 pb-2">
          <Select.Value />
          <Select.ClearButton />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {MuscleGroupValidator.members.map((muscleGroup) => (
              <ListBox.Item
                key={muscleGroup.value}
                id={muscleGroup.value}
                textValue={muscleGroup.value}
              >
                {muscleGroup.value}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

      <Select
        className="relative"
        variant="secondary"
        name="secondaryMuscleGroups"
        selectionMode="multiple"
        placeholder="Select (optional)"
        value={[...secondaryMuscleGroups].filter(
          (group) => !primaryMuscleGroup.has(group),
        )}
        onChange={handleSecondaryMuscleGroupsChange}
      >
        <Label className="text-foreground pointer-events-none absolute top-1.5 left-3 z-10 text-xs font-normal">
          Secondary Muscle Groups
        </Label>
        <Select.Trigger className="pt-6 pb-2">
          <Select.Value />
          <Select.ClearButton />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {filteredSecondaryMuscleGroups.map((muscleGroup) => (
              <ListBox.Item
                key={muscleGroup.value}
                id={muscleGroup.value}
                textValue={muscleGroup.value}
              >
                {muscleGroup.value}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

      <Select
        className="relative"
        variant="secondary"
        name="exerciseType"
        isRequired
        selectionMode="single"
        placeholder="Select"
        value={Array.from(exerciseType)[0] ?? null}
        onChange={handleSelectionChange(setExerciseType)}
      >
        <Label className="text-foreground pointer-events-none absolute top-1.5 left-3 z-10 text-xs font-normal">
          Exercise Type
        </Label>
        <Select.Trigger className="pt-6 pb-2">
          <Select.Value />
          <Select.ClearButton />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {ExerciseTypeValidator.members.map((exercise) => (
              <ListBox.Item
                key={exercise.value}
                id={exercise.value}
                textValue={exercise.value}
              >
                {exercise.value}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

      {equipment.size === 0 ||
      exerciseType.size === 0 ||
      primaryMuscleGroup.size === 0 ? (
        <p
          role="status"
          aria-live="polite"
          className="text-foreground/60 text-center text-sm"
        >
          Select equipment, exercise type and a primary muscle group to save.
        </p>
      ) : null}
      <Button
        type="submit"
        className="w-full"
        variant="primary"
        isPending={isSaving}
        isDisabled={
          equipment.size === 0 ||
          exerciseType.size === 0 ||
          primaryMuscleGroup.size === 0
        }
      >
        {isSaving ? undefined : <Save />}
        {isSaving ? "Saving…" : "Save"}
      </Button>

      <Accordion allowsMultipleExpanded>
        <Accordion.Item
          id="muscle-group-coefficients"
          isDisabled={allMuscleGroups.length === 0}
        >
          <Accordion.Heading>
            <Accordion.Trigger className="px-0">
              Muscle Group Coefficients
              <Accordion.Indicator />
            </Accordion.Trigger>
          </Accordion.Heading>
          <Accordion.Panel>
            <Accordion.Body>
              {allMuscleGroups.map((mg) => (
                <Slider
                  key={mg}
                  className="secondary-slider"
                  maxValue={1.0}
                  minValue={0.1}
                  step={0.1}
                  value={muscleGroupWeight[mg] ?? 0.5}
                  onChange={(weight) => {
                    if (typeof weight === "number") {
                      setMuscleGroupWeight((prev) => ({
                        ...prev,
                        [mg]: weight,
                      }));
                    }
                  }}
                >
                  <Label>{mg}</Label>
                  <Slider.Output />
                  <Slider.Track>
                    <Slider.Fill />
                    <Slider.Thumb />
                    <Slider.Steps />
                  </Slider.Track>
                </Slider>
              ))}
            </Accordion.Body>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item
          id="bodyweight-factor"
          isDisabled={
            exerciseType.intersection(
              new Set([
                "bodyweight reps",
                "weighted bodyweight",
                "assisted bodyweight",
              ] as ExerciseType[]),
            ).size === 0
          }
        >
          <Accordion.Heading>
            <Accordion.Trigger className="px-0">
              Bodyweight Factor
              <Accordion.Indicator />
            </Accordion.Trigger>
          </Accordion.Heading>
          <Accordion.Panel>
            <Accordion.Body>
              <Slider
                className="secondary-slider"
                maxValue={1}
                minValue={0.05}
                value={bodyweightFactor}
                step={0.05}
                onChange={(value) => {
                  if (typeof value === "number") {
                    setBodyweightFactor(value);
                  }
                }}
              >
                <Label>Bodyweight Factor</Label>
                <Slider.Output>
                  {({ state }) =>
                    `${Math.round((state.values[0] ?? 0) * 100)}%`
                  }
                </Slider.Output>
                <Slider.Track>
                  <Slider.Fill />
                  <Slider.Thumb />
                  <Slider.Steps />
                </Slider.Track>
              </Slider>
            </Accordion.Body>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </Form>
  );
}
