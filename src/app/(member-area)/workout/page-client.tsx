"use client";

import BottomNavbar from "@/app/(member-area)/bottom-navbar";
import ConfirmationDialog from "@/components/confirmation-dialog";
import DrawerMenu from "@/components/drawer-menu/drawer-menu";
import DrawerMenuContent from "@/components/drawer-menu/drawer-menu-content";
import DrawerMenuTrigger from "@/components/drawer-menu/drawer-menu-trigger";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import PageContainer from "@/components/page-container";
import {
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
} from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import {
  Button,
  Card,
  MenuItem,
  Modal,
  Spinner,
  cn,
  toast,
  useOverlayState,
} from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { useMutation } from "convex/react";
import {
  Copy,
  Ellipsis,
  NotepadText,
  Pen,
  Plus,
  Search,
  Share,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function PageClient() {
  const {
    data: routines,
    isPending,
    isSuccess,
  } = useQueryWithStatus(api.routines.custom);
  const createWorkout = useMutation(api.activeWorkouts.create);
  const { push } = useRouter();

  const startingDisclosure = useOverlayState();

  const startWorkout = async (id?: Id<"routines">) => {
    startingDisclosure.open();
    try {
      const workoutId = await createWorkout({ id });
      push(`/workout/live/${workoutId}`);
    } catch {
      startingDisclosure.close();
      toast.danger("Failed to start workout");
    }
  };

  return (
    <>
      <PageContainer bottomNavbar={<BottomNavbar />}>
        <TypographyH1 className="text-lg font-semibold">
          Quick Start
        </TypographyH1>
        <Button
          size="lg"
          variant="secondary"
          className="text-foreground"
          fullWidth
          onPress={() => startWorkout()}
        >
          <Plus />
          Start Empty Workout
        </Button>
        <TypographyH2>Routines</TypographyH2>
        <div className="grid grid-cols-2 gap-4">
          <Link
            href="/workout/create-routine"
            className={cn(
              buttonVariants({ size: "lg", variant: "secondary" }),
              "text-foreground w-full",
            )}
          >
            <NotepadText />
            New Routine
          </Link>
          <Button
            size="lg"
            variant="secondary"
            className="under-construction text-foreground w-full"
          >
            <Search />
            Explore
          </Button>
        </div>
        <TypographyH3>My Routines</TypographyH3>
        {isPending && <FullscreenSpinner />}
        {isSuccess &&
          routines.map((r) => (
            <Card key={r._id} className="rounded-2xl p-2">
              {/* v3 Card.Header is flex-col; restore the v2 row so the menu sits top-right. */}
              <Card.Header className="flex-row items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <TypographyH4 className="text-foreground text-xl font-semibold">
                    {r.name}
                  </TypographyH4>
                  <p className="text-foreground/80 text-sm">
                    {r.exercises.map((e) => e.name).join(", ")}
                  </p>
                </div>
                <RoutineMenu id={r._id} />
              </Card.Header>
              <Card.Footer>
                <Button
                  fullWidth
                  variant="primary"
                  onPress={() => startWorkout(r._id)}
                >
                  Start Routine
                </Button>
              </Card.Footer>
            </Card>
          ))}
        {isSuccess && routines.length === 0 && (
          <p className="text-foreground/60 text-sm">
            No routines yet. Create one to save a set of exercises for quick
            starts.
          </p>
        )}
      </PageContainer>

      <Modal state={startingDisclosure}>
        <Modal.Backdrop variant="blur" isDismissable={false}>
          <Modal.Container placement="center">
            <Modal.Dialog>
              <Modal.Body className="p-4">
                <div className="flex flex-row items-center justify-center gap-4">
                  <Spinner />
                  Starting workout…
                </div>
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </>
  );
}
function RoutineMenu({ id }: { id: Id<"routines"> }) {
  const removeRoutine = useMutation(api.routines.remove);

  const removeDisclosure = useOverlayState();

  const { push } = useRouter();

  return (
    <>
      <DrawerMenu
        trigger={
          <DrawerMenuTrigger>
            <Button
              isIconOnly
              variant="ghost"
              size="md"
              className="aspect-square size-10 shrink-0"
              aria-label="Routine menu"
            >
              <Ellipsis size={20} />
            </Button>
          </DrawerMenuTrigger>
        }
        content={
          <DrawerMenuContent ariaLabel="Routine Menu">
            <MenuItem
              key="share"
              id="share"
              className="under-construction"
              textValue="Share routine"
            >
              <Share />
              Share routine
            </MenuItem>
            <MenuItem
              key="duplicate"
              id="duplicate"
              className="under-construction"
              textValue="Duplicate routine"
            >
              <Copy />
              Duplicate routine
            </MenuItem>
            <MenuItem
              key="edit"
              id="edit"
              textValue="Edit routine"
              onAction={() => {
                push(`/workout/edit-routine/${id}`);
              }}
            >
              <Pen />
              Edit routine
            </MenuItem>
            <MenuItem
              key="delete"
              id="delete"
              variant="danger"
              className="text-danger"
              textValue="Remove routine"
              onAction={removeDisclosure.open}
            >
              <X />
              Remove routine
            </MenuItem>
          </DrawerMenuContent>
        }
      />
      <ConfirmationDialog
        disclosure={removeDisclosure}
        titleText="Are you sure you want to remove this routine? This action cannot be undone."
        confirmText="Remove routine"
        onConfirm={() => removeRoutine({ id })}
      />
    </>
  );
}
