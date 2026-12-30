"use client";

import { useProfileContext } from "@/components/profile/profile-context";
import ProfileShareButton from "@/components/profile/profile-share-button";
import { Button } from "@heroui/react";
import { Settings } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Navbar() {
  const router = useRouter();
  const { push } = router;
  const { profileUser } = useProfileContext();

  // Restore the prefetch the replaced <Link>s provided.
  useEffect(() => {
    router.prefetch("/profile/edit");
    router.prefetch("/profile/settings");
  }, [router]);

  return (
    <div className="grid grid-cols-4 items-center py-3">
      <div>
        <Button
          onPress={() => push("/profile/edit")}
          variant="ghost"
          className="text-accent"
        >
          Edit Profile
        </Button>
      </div>

      <span className="col-span-2 text-center text-sm">
        {profileUser?.username}
      </span>

      <div className="flex justify-end gap-2">
        <ProfileShareButton />
        <Button
          onPress={() => push("/profile/settings")}
          variant="ghost"
          isIconOnly
          aria-label="Settings"
        >
          <Settings />
        </Button>
      </div>
    </div>
  );
}
