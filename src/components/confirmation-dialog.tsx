import { Button, Modal } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import { X } from "lucide-react";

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
  onConfirm?: () => void;
}) {
  return (
    <Modal state={disclosure}>
      <Modal.Backdrop variant="blur">
        <Modal.Container placement="center">
          <Modal.Dialog>
            <Modal.CloseTrigger aria-label="Close dialog">
              {/* size prop is dead: CloseButton CSS forces svg to size-4
                  (16px), matching the v2 bare X. */}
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
                onPress={
                  onConfirm
                    ? () => {
                        onConfirm();
                        disclosure.close();
                      }
                    : undefined
                }
              >
                {confirmText}
              </Button>
              <Button
                variant="secondary"
                className="text-foreground w-full"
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
