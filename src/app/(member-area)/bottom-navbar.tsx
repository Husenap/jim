"use client";

import ConfirmationDialog from "@/components/confirmation-dialog";
import { api } from "@/convex/_generated/api";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Button, Separator, useOverlayState } from "@heroui/react";
import { useMutation } from "convex/react";
import { Dumbbell, Home, Play, User, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

export default function BottomNavbar() {
  const pathname = usePathname();
  const { data: activeWorkout, isSuccess } = useQueryWithStatus(
    api.activeWorkouts.current,
  );
  const router = useRouter();
  const { push } = router;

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

  // Buttons use onPress (HeroUI v3 Button has no href); restore the
  // prefetch <Link> provided by prefetching every tab target.
  useEffect(() => {
    tabs.forEach((tab) => router.prefetch(tab.href));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  return (
    <>
      {isSuccess && activeWorkout && (
        <>
          <div className="flex flex-col gap-2 p-2">
            <span className="text-center">Workout in progress</span>
            <div className="flex flex-row justify-around">
              <Button
                variant="ghost"
                className="text-accent"
                size="lg"
                onPress={() => push(`/workout/live/${activeWorkout?._id}`)}
              >
                <Play size={20} />
                Resume
              </Button>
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
            <Button
              onPress={() => push(tab.href)}
              variant={pathname.startsWith(tab.href) ? "primary" : "ghost"}
              className={`bottom-nav-tab ${pathname.startsWith(tab.href) ? "" : "text-accent"}`}
            >
              {tab.icon}
              {tab.title}
            </Button>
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
