"use client";

import FullscreenSpinner from "@/components/fullscreen-spinner";
import Routine from "@/components/routine/routine";
import RoutineEditor, {
  RoutineData,
} from "@/components/routine/routine-editor";
import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { useMutation } from "convex/react";
import { Dispatch, SetStateAction, use, useState } from "react";
import { v4 as uuidv4 } from "uuid";

export default function PageClient({
  params,
}: {
  params: Promise<{ routineId: Id<"routines"> }>;
}) {
  const { routineId } = use(params);

  const { data, isPending, isError } = useQueryWithStatus(api.routines.get, {
    routineId,
  });
  const updateRoutine = useMutation(api.routines.update);

  const [title, setTitleState] = useState<string>("");
  const [exercises, setExercisesState] = useState(
    [] as { exercise: Doc<"exercises">; id: string; superset?: number }[],
  );
  // Local edits are protected from query refetches: the render-phase sync
  // below only applies while the editor is pristine. A successful save
  // clears the flag so the next server result re-syncs.
  const [isDirty, setIsDirty] = useState(false);
  const setTitle: Dispatch<SetStateAction<string>> = (value) => {
    setTitleState(value);
    setIsDirty(true);
  };
  const setExercises: Dispatch<
    SetStateAction<
      { exercise: Doc<"exercises">; id: string; superset?: number }[]
    >
  > = (value) => {
    setExercisesState(value);
    setIsDirty(true);
  };

  // Adjust local editor state during render when the query result changes,
  // instead of syncing it in an effect. Sync only while not dirty, so a
  // refetch cannot overwrite in-progress edits.
  const [prevData, setPrevData] = useState(data);
  if (data !== prevData) {
    setPrevData(data);
    if (data && !isDirty) {
      setTitleState(data.name);
      setExercisesState(
        data.exercises.map((e, i) => ({
          exercise: e,
          superset: data.exercisesData?.[i].superset,
          id: uuidv4(),
        })),
      );
    }
  }

  const onUpdate = async (routineData: RoutineData) => {
    await updateRoutine({
      routineId,
      ...routineData,
    });
    setIsDirty(false);
  };

  if (isError) {
    return <span role="alert">Failed to load routine!</span>;
  }

  if (isPending) {
    return <FullscreenSpinner />;
  }

  return (
    <Routine
      props={{
        title,
        setTitle,
        exercises,
        setExercises,
      }}
    >
      <RoutineEditor
        titleText="Edit Routine"
        confirmText="Update"
        onConfirm={onUpdate}
      />
    </Routine>
  );
}
