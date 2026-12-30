"use client";

import { useProfileContext } from "@/components/profile/profile-context";
import ProfileShareButton from "@/components/profile/profile-share-button";
import { cn } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { Settings } from "lucide-react";
import Link from "next/link";

export default function Navbar() {
  const { profileUser } = useProfileContext();

  return (
    <div className="grid grid-cols-4 items-center py-3">
      <div>
        <Link
          href="/profile/edit"
          className={cn(buttonVariants({ variant: "ghost" }), "text-accent")}
        >
          Edit Profile
        </Link>
      </div>

      <span className="col-span-2 text-center text-sm">
        {profileUser?.username}
      </span>

      <div className="flex justify-end gap-2">
        <ProfileShareButton />
        <Link
          href="/profile/settings"
          aria-label="Settings"
          className={cn(buttonVariants({ isIconOnly: true, variant: "ghost" }))}
        >
          <Settings />
        </Link>
      </div>
    </div>
  );
}
