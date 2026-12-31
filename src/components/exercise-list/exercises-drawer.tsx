import DrawerPageContainer from "@/components/drawer-page-container";
import Exercises from "@/components/exercise-list/exercises";
import ExercisesList from "@/components/exercise-list/exercises-list";
import ExercisesNavbar from "@/components/exercise-list/exercises-navbar";
import { Doc } from "@/convex/_generated/dataModel";
import { Drawer, useOverlayState } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";

export type ExerciseDrawerSelectCallback = (exercise: Doc<"exercises">) => void;

export default function ExercisesDrawer({
  children,
  title,
  onSelect,
  disclosure,
}: {
  children?: (onOpen: () => void) => React.ReactNode;
  title?: string;
  onSelect?: ExerciseDrawerSelectCallback;
  disclosure?: UseOverlayStateReturn;
}) {
  // Unconditional, like useDrawerMenu: the caller's disclosure, when
  // given, overrides the internal one, but the hook must not be
  // conditional on its presence.
  const internalDisclosure = useOverlayState();
  const state = disclosure ?? internalDisclosure;

  return (
    <>
      {children?.(state.open)}
      <Drawer state={state}>
        <Drawer.Backdrop>
          <Drawer.Content placement="right">
            <Drawer.Dialog className="h-full w-full max-w-none p-0">
              <Exercises>
                <DrawerPageContainer
                  topNavbar={
                    <ExercisesNavbar onClose={state.close} title={title} />
                  }
                >
                  <ExercisesList
                    onSelect={
                      onSelect
                        ? (e) => {
                            onSelect(e);
                            state.close();
                          }
                        : undefined
                    }
                  />
                </DrawerPageContainer>
              </Exercises>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer>
    </>
  );
}
