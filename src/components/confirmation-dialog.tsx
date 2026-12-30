import { Button, Modal, toast } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import { X } from "lucide-react";
import { useState } from "react";

export default function ConfirmationDialog({
  disclosure,
  titleText,
  confirmText,
  cancelText,
  onConfirm,
}: {
  disclosure: UseOverlayStateReturn;
  titleText: string;
  confirmText: string;
  cancelText?: string;
  onConfirm?: () => Promise<unknown> | void;
}) {
  const [isPending, setIsPending] = useState(false);
  return (
    <Modal state={disclosure}>
      <Modal.Backdrop variant="blur" isDismissable={!isPending}>
        <Modal.Container placement="center">
          <Modal.Dialog>
            <Modal.CloseTrigger
              aria-label="Close dialog"
              isDisabled={isPending}
            >
              {/* The X is sized by CloseTrigger's CSS (size-4, 16px). */}
              <X />
            </Modal.CloseTrigger>
            <Modal.Header className="text-center text-balance">
              <Modal.Heading>{titleText}</Modal.Heading>
            </Modal.Header>
            {/* v3 Modal.Body is not a flex container (v2 stacked with
                gap-3 and stretched buttons full-width). v3 buttons
                also set w-fit, so stretch them explicitly. */}
            <Modal.Body className="flex flex-col gap-3 py-4">
              <Button
                variant="danger"
                className="w-full"
                isPending={isPending}
                isDisabled={isPending}
                onPress={
                  onConfirm
                    ? async () => {
                        if (isPending) return;
                        setIsPending(true);
                        try {
                          await onConfirm();
                          disclosure.close();
                        } catch {
                          toast.danger("Action failed — please try again");
                        } finally {
                          setIsPending(false);
                        }
                      }
                    : undefined
                }
              >
                {confirmText}
              </Button>
              <Button
                variant="secondary"
                className="text-foreground w-full"
                isDisabled={isPending}
                onPress={disclosure.close}
              >
                {cancelText ?? "Cancel"}
              </Button>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
