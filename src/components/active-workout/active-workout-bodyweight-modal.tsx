import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import InputField from "@/components/input/input-field";
import { Button, Modal } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import { useState } from "react";

export default function ActiveWorkoutBodyweightModal({
  disclosure,
}: {
  disclosure: UseOverlayStateReturn;
}) {
  const [value, setValue] = useState("");
  const { activeWorkout, setBodyweight } = useActiveWorkoutContext();

  return (
    <Modal state={disclosure}>
      <Modal.Backdrop variant="blur">
        <Modal.Container placement="center">
          <Modal.Dialog>
            <Modal.Header>
              <Modal.Heading>Set Bodyweight</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <InputField
                numberOnly
                allowDecimals
                label="Today's Bodyweight"
                value={value?.toString() ?? ""}
                onValueChange={setValue}
              />
              <Button
                variant="primary"
                isDisabled={value.length <= 0}
                onPress={() => {
                  setBodyweight({
                    workoutId: activeWorkout!._id,
                    bodyweight: parseFloat(value) || undefined,
                  });
                  disclosure.close();
                }}
              >
                Set Bodyweight
              </Button>
              <Button
                variant="ghost"
                className="text-accent"
                onPress={disclosure.close}
              >
                Cancel
              </Button>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
