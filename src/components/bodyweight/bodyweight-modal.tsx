import InputField from "@/components/input/input-field";
import {
  BODYWEIGHT_ERROR_MESSAGE,
  parseBodyweightInput,
} from "@/utils/bodyweight";
import { Button, Modal, toast } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import { X } from "lucide-react";
import { useState } from "react";

export default function BodyweightModal({
  disclosure,
  onSubmit,
}: {
  disclosure: UseOverlayStateReturn;
  onSubmit: (bodyweight: number | undefined) => Promise<unknown> | void;
}) {
  const [value, setValue] = useState("");
  const [isPending, setIsPending] = useState(false);
  // Fresh form on every open: without this, a previous value (including a
  // stale invalid one with submit disabled) would greet the next open.
  // Render-phase adjustment (same pattern as DebouncedInput) instead of
  // an effect, so the reset lands before the dialog first paints.
  const [prevIsOpen, setPrevIsOpen] = useState(disclosure.isOpen);
  if (disclosure.isOpen !== prevIsOpen) {
    setPrevIsOpen(disclosure.isOpen);
    if (disclosure.isOpen) setValue("");
  }
  // Shared with the profile edit page: empty clears, positive finite
  // sets, anything else (0/negatives/non-numeric) is invalid.
  const parsed = parseBodyweightInput(value);
  const isInvalid = parsed === null;

  return (
    <Modal state={disclosure}>
      <Modal.Backdrop variant="blur" isDismissable={!isPending}>
        <Modal.Container placement="center">
          <Modal.Dialog>
            <Modal.CloseTrigger
              aria-label="Close dialog"
              isDisabled={isPending}
            >
              <X />
            </Modal.CloseTrigger>
            <Modal.Header>
              <Modal.Heading>Set Bodyweight</Modal.Heading>
            </Modal.Header>
            {/* v3 Modal.Body is not a flex container (v2 stacked with
                gap-3 and stretched buttons full-width). */}
            <Modal.Body className="flex flex-col gap-3 py-4">
              <InputField
                numberOnly
                allowDecimals
                allowNegative
                isInvalid={isInvalid}
                isDisabled={isPending}
                errorMessage={BODYWEIGHT_ERROR_MESSAGE}
                label="Today's Bodyweight"
                suffix={<span className="text-foreground/60 text-sm">kg</span>}
                value={value}
                onValueChange={setValue}
              />
              <Button
                variant="primary"
                className="w-full"
                isPending={isPending}
                isDisabled={isInvalid || isPending}
                onPress={async () => {
                  if (parsed === null || isPending) return;
                  setIsPending(true);
                  try {
                    await onSubmit(parsed);
                    disclosure.close();
                  } catch {
                    toast.danger("Failed to set bodyweight");
                  } finally {
                    setIsPending(false);
                  }
                }}
              >
                Set Bodyweight
              </Button>
              <Button
                variant="ghost"
                className="text-accent self-center"
                isDisabled={isPending}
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
