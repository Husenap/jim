import DrawerPageContainer from "@/components/drawer-page-container";
import CreateExerciseForm from "@/components/exercise-list/create/create-exercise-form";
import CreateExerciseNavbar from "@/components/exercise-list/create/create-exercise-navbar";
import Exercises from "@/components/exercise-list/exercises";
import { Drawer, useOverlayState } from "@heroui/react";

export default function CreateExerciseDrawer({
  children,
}: {
  children?: (onOpen: () => void) => React.ReactNode;
}) {
  const disclosure = useOverlayState();

  return (
    <>
      {children && children(disclosure.open)}
      <Exercises>
        <Drawer state={disclosure}>
          <Drawer.Backdrop>
            <Drawer.Content placement="right">
              <Drawer.Dialog className="h-full w-full max-w-none p-0">
                <DrawerPageContainer
                  topNavbar={
                    <CreateExerciseNavbar onClose={disclosure.close} />
                  }
                >
                  <CreateExerciseForm onClose={disclosure.close} />
                </DrawerPageContainer>
              </Drawer.Dialog>
            </Drawer.Content>
          </Drawer.Backdrop>
        </Drawer>
      </Exercises>
    </>
  );
}
