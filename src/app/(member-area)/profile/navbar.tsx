"use client";

import { useProfileContext } from "@/components/profile/profile-context";
import ProfileShareButton from "@/components/profile/profile-share-button";
import { Button } from "@heroui/react";
import { Settings } from "lucide-react";
import Link from "next/link";

export default function Navbar() {
  const { profileUser } = useProfileContext();

  return (
    <div className="grid grid-cols-4 items-center py-3">
      <div>
        <Link href="/profile/edit">
          <Button variant="ghost" className="text-accent">
            Edit Profile
          </Button>
        </Link>
      </div>

      <span className="col-span-2 text-center text-sm">
        {profileUser?.username}
      </span>

      <div className="flex justify-end gap-2">
        <ProfileShareButton />
        <Link href="/profile/settings">
          <Button variant="ghost" isIconOnly aria-label="Settings">
            <Settings />
          </Button>
        </Link>
      </div>
    </div>
  );
}
