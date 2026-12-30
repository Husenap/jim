"use client";

import ConfirmationDialog from "@/components/confirmation-dialog";
import { api } from "@/convex/_generated/api";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Button, Separator, cn, useOverlayState } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { useMutation } from "convex/react";
import { Dumbbell, Home, Play, User, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BottomNavbar() {
  const pathname = usePathname();
  const { data: activeWorkout, isSuccess } = useQueryWithStatus(
    api.activeWorkouts.current,
  );

  const tabs = [
    {
      href: "/home",
      title: "Home",
      icon: <Home />,
    },
    {
      href: "/workout",
      title: "Workout",
      icon: <Dumbbell />,
    },
    {
      href: "/profile",
      title: "Profile",
      icon: <User />,
    },
  ];

  return (
    <>
      {isSuccess && activeWorkout && (
        <>
          <div className="flex flex-col gap-2 p-2">
            <span className="text-center">Workout in progress</span>
            <div className="flex flex-row justify-around">
              <Link
                href={`/workout/live/${activeWorkout._id}`}
                className={cn(
                  buttonVariants({ size: "lg", variant: "ghost" }),
                  "text-accent",
                )}
              >
                <Play size={20} />
                Resume
              </Link>
              <WorkoutDiscardButton />
            </div>
          </div>
          <Separator />
        </>
      )}
      <div className="flex w-full flex-row items-center justify-around">
        {tabs.map((tab) => (
          <div
            key={tab.href}
            className="flex flex-1 items-center justify-center gap-2 p-2"
          >
            <Link
              href={tab.href}
              className={cn(
                buttonVariants({
                  variant: pathname.startsWith(tab.href) ? "primary" : "ghost",
                }),
                "bottom-nav-tab",
                pathname.startsWith(tab.href) ? "" : "text-accent",
              )}
            >
              {tab.icon}
              {tab.title}
            </Link>
          </div>
        ))}
      </div>
    </>
  );
}

function WorkoutDiscardButton() {
  const disclosure = useOverlayState();
  const removeActiveWorkout = useMutation(api.activeWorkouts.remove);

  return (
    <>
      <Button
        variant="ghost"
        className="text-danger"
        size="lg"
        onPress={disclosure.open}
      >
        <X size={20} />
        Discard
      </Button>
      <ConfirmationDialog
        disclosure={disclosure}
        titleText="Are you sure you want to discard the workout in progress?"
        confirmText="Discard Workout"
        onConfirm={removeActiveWorkout}
      />
    </>
  );
}
