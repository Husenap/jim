import DrawerPageContainer from "@/components/drawer-page-container";
import Exercises from "@/components/exercise-list/exercises";
import ExercisesList from "@/components/exercise-list/exercises-list";
import ExercisesNavbar from "@/components/exercise-list/exercises-navbar";
import { Doc } from "@/convex/_generated/dataModel";
import { Drawer, DrawerContent, useDisclosure } from "@heroui/react";
import type { UseDisclosureReturn } from "@heroui/use-disclosure";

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
  disclosure?: UseDisclosureReturn;
}) {
  const internalDisclosure = useDisclosure();
  const { isOpen, onOpen, onOpenChange } = disclosure ?? internalDisclosure;

  return (
    <>
      {children?.(onOpen)}
      <Drawer
        placement="right"
        hideCloseButton
        size="full"
        isOpen={isOpen}
        onOpenChange={onOpenChange}
      >
        <DrawerContent>
          {(onClose) => (
            <Exercises>
              <DrawerPageContainer
                topNavbar={<ExercisesNavbar onClose={onClose} title={title} />}
              >
                <ExercisesList
                  onSelect={
                    onSelect
                      ? (e) => {
                          onSelect(e);
                          onClose();
                        }
                      : undefined
                  }
                />
              </DrawerPageContainer>
            </Exercises>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
