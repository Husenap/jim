import { useExercisesContext } from "@/components/exercise-list/exercises-context";
import {
  Equipment,
  EquipmentValidator,
  MuscleGroup,
  MuscleGroupValidator,
} from "@/convex/schema";
import { InputGroup, ListBox, Select } from "@heroui/react";
import { Search } from "lucide-react";

// Multi-select `onChange` payloads are not typed reliably across
// selection modes: normalize `Key | Key[] | Set<Key> | null` (clear)
// into a Set instead of assuming an array.
function normalizeSelection<T>(keys: unknown): Set<T> {
  if (keys instanceof Set) return new Set(keys as Iterable<T>);
  if (Array.isArray(keys)) return new Set(keys as T[]);
  if (keys == null) return new Set();
  return new Set([keys as T]);
}

export default function ExercisesFilter() {
  const {
    search,
    setSearch,
    muscleGroup,
    setMuscleGroup,
    equipment,
    setEquipment,
  } = useExercisesContext();

  return (
    <div className="flex flex-col gap-2 py-3">
      <InputGroup variant="secondary" fullWidth>
        <InputGroup.Prefix>
          <Search size={18} />
        </InputGroup.Prefix>
        <InputGroup.Input
          aria-label="Search exercises"
          placeholder="Type to search..."
          type="search"
          autoComplete="off"
          onChange={(e) => setSearch(e.currentTarget.value)}
          value={search}
        />
      </InputGroup>
      <div className="grid grid-cols-2 gap-2">
        <Select
          variant="secondary"
          aria-label="Equipment"
          fullWidth
          selectionMode="multiple"
          placeholder="All Equipment"
          value={[...equipment]}
          onChange={(keys) => setEquipment(normalizeSelection<Equipment>(keys))}
        >
          <Select.Trigger>
            <Select.Value className="whitespace-nowrap" />
            <Select.ClearButton />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {EquipmentValidator.members.map((eq) => (
                <ListBox.Item key={eq.value} id={eq.value} textValue={eq.value}>
                  {eq.value}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
        <Select
          variant="secondary"
          aria-label="Muscle Group"
          fullWidth
          selectionMode="multiple"
          placeholder="All Muscles"
          value={[...muscleGroup]}
          onChange={(keys) =>
            setMuscleGroup(normalizeSelection<MuscleGroup>(keys))
          }
        >
          <Select.Trigger>
            <Select.Value className="whitespace-nowrap" />
            <Select.ClearButton />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {MuscleGroupValidator.members.map((mg) => (
                <ListBox.Item key={mg.value} id={mg.value} textValue={mg.value}>
                  {mg.value}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      </div>
    </div>
  );
}
