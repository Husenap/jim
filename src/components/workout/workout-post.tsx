import ConfirmationDialog from "@/components/confirmation-dialog";
import DrawerMenu from "@/components/drawer-menu/drawer-menu";
import DrawerMenuContent from "@/components/drawer-menu/drawer-menu-content";
import DrawerMenuTrigger from "@/components/drawer-menu/drawer-menu-trigger";
import ExerciseAvatar from "@/components/exercise-avatar";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import { usePostContext } from "@/components/post/post-context";
import { TypographyH2 } from "@/components/typography";
import WorkoutButtons from "@/components/workout/workout-buttons";
import WorkoutCommentsDrawer from "@/components/workout/workout-comments-drawer";
import WorkoutCommentsPreview from "@/components/workout/workout-comments-preview";
import WorkoutLikesAndComments from "@/components/workout/workout-likes-and-comments";
import WorkoutStats from "@/components/workout/workout-stats";
import WorkoutTitleDescription from "@/components/workout/workout-title-description";
import WorkoutUser from "@/components/workout/workout-user";
import { api } from "@/convex/_generated/api";
import GetSupersetColor, {
  supersetRingClasses,
} from "@/utils/workout/superset";
import {
  Button,
  Card,
  MenuItem,
  Pressable,
  Separator,
  useOverlayState,
} from "@heroui/react";
import { useMutation } from "convex/react";
import { Ellipsis, X } from "lucide-react";
import { useRouter } from "next/navigation";

export default function WorkoutPost() {
  const { workout, user, currentUser } = usePostContext();

  const removeWorkout = useMutation(api.workouts.remove).withOptimisticUpdate(
    (localStore, { workoutId }) => {
      if (!currentUser) return;

      // Paginated feed entries are `{ workout, user }`.
      for (const query of localStore.getAllQueries(
        api.workouts.paginatedWorkouts,
      )) {
        if (query.value) {
          // Copy before filtering: never mutate the cached result
          // in place (see updateSet in use-active-workout.ts).
          localStore.setQuery(api.workouts.paginatedWorkouts, query.args, {
            ...query.value,
            page: query.value.page.filter((r) => r.workout._id !== workoutId),
          });
        }
      }

      // `workouts.get` caches hold raw workout docs (`_id` directly),
      // or `null` for an explicit-but-missing user (#129).
      for (const query of localStore.getAllQueries(api.workouts.get)) {
        if (query.value) {
          localStore.setQuery(
            api.workouts.get,
            query.args,
            query.value.filter((w) => w._id !== workoutId),
          );
        }
      }

      // Detail view: evict only if the cached workout is this one.
      const details = localStore.getQuery(api.workouts.details, { workoutId });
      if (details?.workout._id === workoutId) {
        localStore.setQuery(api.workouts.details, { workoutId }, null);
      }
    },
  );

  const { push } = useRouter();
  const removeDisclosure = useOverlayState();

  if (!workout || !user) return <FullscreenSpinner></FullscreenSpinner>;

  return (
    <Card className="rounded-none">
      <Card.Header className="flex flex-col items-start gap-2">
        <div className="flex w-full flex-row">
          <WorkoutUser />
          {workout.userId === currentUser?._id && (
            <DrawerMenu
              trigger={
                <DrawerMenuTrigger>
                  <Button
                    isIconOnly
                    variant="ghost"
                    size="md"
                    aria-label="Post menu"
                  >
                    <Ellipsis size={20} />
                  </Button>
                </DrawerMenuTrigger>
              }
              content={
                <DrawerMenuContent ariaLabel="Workout Menu">
                  <MenuItem
                    key="delete"
                    id="delete"
                    variant="danger"
                    className="text-danger"
                    textValue="Remove workout"
                    onAction={removeDisclosure.open}
                  >
                    <X />
                    Remove workout
                  </MenuItem>
                </DrawerMenuContent>
              }
            />
          )}
        </div>
        <WorkoutTitleDescription />
        <WorkoutStats />
      </Card.Header>
      {/* Card root has p-4; the -mx-4 wrapper bleeds the divider to the card edges. */}
      <div className="-mx-4">
        <Separator />
      </div>
      <Card.Content className="flex flex-col gap-4">
        <Pressable onPress={() => push(`/post/${workout._id}`)}>
          <div
            className="focus-visible:outline-foreground flex cursor-pointer flex-col gap-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            role="button"
            aria-label="View full workout details"
          >
            <TypographyH2>Workout</TypographyH2>
            {workout.exercises.slice(0, 3).map((w, i) => (
              <div key={i} className="flex flex-row items-center gap-2">
                <ExerciseAvatar
                  name={w.exercise.name}
                  imageURL={w.exercise.imageURL}
                  color={
                    w.superset !== undefined
                      ? GetSupersetColor(w.superset)
                      : undefined
                  }
                  className={
                    w.superset !== undefined
                      ? `ring-2 ${supersetRingClasses[GetSupersetColor(w.superset)]}`
                      : undefined
                  }
                />
                <span className="flex-1">
                  {w.sets.length} sets {w.exercise.name}
                </span>
              </div>
            ))}
            {workout.exercises.length > 3 && (
              <div className="text-foreground/60 text-center text-sm">
                See {workout.exercises.length - 3} more exercises
              </div>
            )}
          </div>
        </Pressable>
      </Card.Content>
      <Card.Content>
        <WorkoutLikesAndComments />
      </Card.Content>
      <div className="-mx-4">
        <Separator />
      </div>
      <Card.Footer>
        <WorkoutButtons />
      </Card.Footer>
      <WorkoutCommentsPreview />
      <WorkoutCommentsDrawer />
      <ConfirmationDialog
        disclosure={removeDisclosure}
        titleText="Are you sure you want to remove this workout? This action cannot be undone."
        confirmText="Remove workout"
        onConfirm={() => removeWorkout({ workoutId: workout._id })}
      />
    </Card>
  );
}
