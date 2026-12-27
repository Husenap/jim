"use client";

import Navbar from "@/app/(member-area)/profile/edit/navbar";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import PageContainer from "@/components/page-container";
import { TypographyH2 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Button, Form, Input, Textarea } from "@heroui/react";
import { useMutation } from "convex/react";
import { FormEvent, useState } from "react";

export default function PageClient() {
  const {
    data: user,
    isPending,
    isSuccess,
  } = useQueryWithStatus(api.users.current);

  const [bio, setBio] = useState(user?.bio ?? "");
  const [link, setLink] = useState(user?.link ?? "");
  // Keep bodyweight as a string throughout: the query returns a
  // number, so storing it verbatim made the Save-disabled comparison
  // below compare number vs string and the render sync reset edits.
  const [bodyweight, setBodyweight] = useState(
    (user?.bodyweight ?? "").toString(),
  );
  const updateProfile = useMutation(api.users.updateProfile);

  // Adjust local form state during render when the query result changes,
  // instead of syncing it in an effect (which renders one stale frame and
  // triggers a cascading render).
  const [prevUser, setPrevUser] = useState(user);
  if (user !== prevUser) {
    setPrevUser(user);
    setBio(user?.bio ?? "");
    setLink(user?.link ?? "");
    setBodyweight((user?.bodyweight ?? "").toString());
  }

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const link = data.link === "" ? undefined : data.link.toString();
    const bio = data.bio === "" ? undefined : data.bio.toString();
    const bodyweight =
      data.bodyweight === ""
        ? undefined
        : parseFloat(data.bodyweight.toString());
    updateProfile({ link, bio, bodyweight });
  };

  return (
    <PageContainer topNavbar={<Navbar />}>
      {isPending && <FullscreenSpinner />}
      {isSuccess}
      {
        <div className="flex w-full flex-col gap-2">
          <TypographyH2>Profile details</TypographyH2>

          <Form
            className="w-full"
            validationBehavior="aria"
            onSubmit={onSubmit}
          >
            <Textarea
              label="Bio"
              labelPlacement="outside"
              name="bio"
              placeholder="Describe yourself"
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              isDisabled={!user}
            />
            <Input
              label="Link"
              labelPlacement="outside"
              name="link"
              placeholder="example.com"
              startContent={
                <div className="pointer-events-none flex items-center">
                  <span className="text-small text-default-400">https://</span>
                </div>
              }
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              isDisabled={!user}
            />
            <Input
              label="Bodyweight (hidden)"
              labelPlacement="outside"
              name="bodyweight"
              placeholder="Your bodyweight"
              endContent={
                <div className="pointer-events-none flex items-center">
                  <span className="text-small text-default-400">kg</span>
                </div>
              }
              type="number"
              min={0}
              step={0.1}
              value={bodyweight}
              onChange={(e) => setBodyweight(e.target.value)}
              isDisabled={!user}
            />
            <Button
              isDisabled={
                (user?.link ?? "") === link &&
                (user?.bio ?? "") === bio &&
                (user?.bodyweight ?? "").toString() === bodyweight
              }
              color="primary"
              type="submit"
            >
              Save
            </Button>
          </Form>
        </div>
      }
    </PageContainer>
  );
}
