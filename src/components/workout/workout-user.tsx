"use client";

import { usePostContext } from "@/components/post/post-context";
import { humanReadableTimeDiff } from "@/utils/time-diff";
import { Avatar } from "@heroui/react";
import Link from "next/link";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function WorkoutUser() {
  const { user, workout } = usePostContext();

  if (!user || !workout) return <></>;

  return (
    <Link
      href={`/user/${user.username}`}
      className="flex flex-1 items-center justify-start gap-3"
    >
      <Avatar>
        {user.imageURL && <Avatar.Image src={user.imageURL} alt={user.name} />}
        <Avatar.Fallback>{initials(user.name)}</Avatar.Fallback>
      </Avatar>
      <div className="flex flex-col">
        <span className="font-semibold">{user.name}</span>
        <span className="text-foreground/70 text-sm">
          {humanReadableTimeDiff({
            startTime: workout.startTime,
          })}
        </span>
      </div>
    </Link>
  );
}
