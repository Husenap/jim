"use client";

import BackButton from "@/components/back-button";
import PageContainer from "@/components/page-container";
import { useProfileContext } from "@/components/profile/profile-context";
import { TypographyH1, TypographyH4 } from "@/components/typography";
import { Doc } from "@/convex/_generated/dataModel";
import {
  Avatar,
  Drawer,
  Pressable,
  Skeleton,
  cn,
  useOverlayState,
} from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import Link from "next/link";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function ProfileUserData() {
  const {
    profileUser,
    workouts,
    numFollowers,
    numFollowees,
    followers,
    followees,
  } = useProfileContext();

  return (
    <>
      {profileUser ? (
        <div className="flex w-full flex-row items-center gap-4">
          <Avatar className="h-20 w-20">
            {profileUser.imageURL && (
              <Avatar.Image src={profileUser.imageURL} alt={profileUser.name} />
            )}
            <Avatar.Fallback>{initials(profileUser.name)}</Avatar.Fallback>
          </Avatar>
          <div className="flex flex-1 flex-col">
            <TypographyH1>{profileUser.name}</TypographyH1>
            <div className="grid w-full grid-cols-3">
              <div className="flex flex-col">
                <TypographyH4>Workouts</TypographyH4>
                <span>{workouts ? workouts.length : "—"}</span>
              </div>
              <div className="flex flex-col">
                <FollowerDrawer
                  title="Followers"
                  numFollowers={numFollowers}
                  followers={followers}
                />
              </div>
              <div className="flex flex-col">
                <FollowerDrawer
                  title="Following"
                  numFollowers={numFollowees}
                  followers={followees}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="inline-flex items-center gap-2">
          <div>
            <Skeleton className="flex h-20 w-20 rounded-full" />
          </div>
        </div>
      )}
    </>
  );
}

function FollowerDrawer({
  title,
  numFollowers,
  followers,
}: {
  title: string;
  numFollowers: number | undefined;
  followers: Doc<"users">[] | undefined;
}) {
  const disclosure = useOverlayState();

  return (
    <>
      <Pressable onPress={disclosure.open}>
        <div
          role="button"
          aria-label={
            numFollowers === undefined
              ? `${title}. View ${title.toLowerCase()} list.`
              : `${title}: ${numFollowers}. View ${title.toLowerCase()} list.`
          }
          className="focus-visible:outline-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <TypographyH4>{title}</TypographyH4>
          <span>{numFollowers ?? "—"}</span>
        </div>
      </Pressable>
      <Drawer state={disclosure}>
        <Drawer.Backdrop>
          <Drawer.Content placement="right">
            <Drawer.Dialog className="h-full w-full max-w-none p-0">
              <PageContainer
                topNavbar={
                  <div className="grid w-full grid-cols-3 items-center py-3">
                    <div>
                      <BackButton onPress={disclosure.close} />
                    </div>
                    <span className="text-center">{title}</span>
                  </div>
                }
              >
                <div className="-mx-2 flex flex-col justify-start">
                  {followers?.map((u, i) => (
                    <Link
                      key={u._id + i}
                      href={`/user/${u.username}`}
                      className={cn(
                        buttonVariants({ variant: "ghost" }),
                        "h-auto w-full justify-start rounded-none p-2",
                      )}
                    >
                      <Avatar>
                        {u.imageURL && (
                          <Avatar.Image src={u.imageURL} alt={u.name} />
                        )}
                        <Avatar.Fallback>{initials(u.name)}</Avatar.Fallback>
                      </Avatar>
                      <span className="flex flex-col items-start">
                        <span className="font-semibold">{u.name}</span>
                        <span className="text-foreground/70 text-sm">
                          @{u.username}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </PageContainer>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer>
    </>
  );
}
