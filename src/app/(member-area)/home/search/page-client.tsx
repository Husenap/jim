"use client";

import Navbar from "@/app/(member-area)/home/search/navbar";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import PageContainer from "@/components/page-container";
import { api } from "@/convex/_generated/api";
import { Avatar, cn } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";

export default function PageClient() {
  const [search, setSearch] = useState("");

  const users = useQuery(api.users.search, {
    search,
  });

  return (
    <PageContainer topNavbar={<Navbar onSearch={setSearch} />}>
      {users === undefined ? (
        <FullscreenSpinner />
      ) : (
        <>
          {users.length <= 0 ? (
            <span>No users found.</span>
          ) : (
            <div className="-mx-2 flex flex-col">
              {users.map((u) => (
                <Link
                  key={u._id}
                  href={`/user/${u.username}`}
                  className={cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-auto w-full justify-start rounded-none p-2",
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Avatar size="sm">
                      <Avatar.Image src={u.imageURL} alt={u.name} />
                      <Avatar.Fallback>
                        {u.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part: string) => part[0])
                          .join("")
                          .toUpperCase()}
                      </Avatar.Fallback>
                    </Avatar>
                    <span className="flex flex-col items-start">
                      <span className="text-sm">{u.name}</span>
                      <span className="text-foreground/60 text-xs">
                        @{u.username}
                      </span>
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
