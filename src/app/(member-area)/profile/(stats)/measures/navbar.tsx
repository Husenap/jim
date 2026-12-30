"use client";

import BackButton from "@/components/back-button";
import BodyweightModal from "@/components/bodyweight/bodyweight-modal";
import { api } from "@/convex/_generated/api";
import { Button, useOverlayState } from "@heroui/react";
import { useMutation } from "convex/react";
import { PersonStanding } from "lucide-react";

export default function Navbar() {
  const disclosure = useOverlayState();
  const updateBodyweight = useMutation(api.users.updateBodyweight);

  return (
    <div className="grid grid-cols-4 items-center py-3">
      <div>
        <BackButton />
      </div>

      <span className="col-span-2 text-center text-sm">Measurements</span>

      <div className="flex justify-end gap-2">
        <Button
          isIconOnly
          variant="ghost"
          aria-label="Set Bodyweight"
          onPress={disclosure.open}
        >
          <PersonStanding />
        </Button>
        <BodyweightModal
          disclosure={disclosure}
          // Patches only bodyweight (bio/link untouched). Empty input
          // submits undefined, which clears the stored value.
          onSubmit={(bodyweight) => updateBodyweight({ bodyweight })}
        />
      </div>
    </div>
  );
}
