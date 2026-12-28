import { Button, Modal } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";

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
            <Modal.Header className="text-center text-balance">
              <Modal.Heading>{titleText}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="py-4">
              <Button
                variant="danger"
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
                className="text-foreground"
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
