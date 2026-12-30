"use client";

import Navbar from "@/app/(member-area)/profile/edit/navbar";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import PageContainer from "@/components/page-container";
import { TypographyH2 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import {
  BODYWEIGHT_ERROR_MESSAGE,
  parseBodyweightInput,
} from "@/utils/bodyweight";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import {
  Button,
  FieldError,
  Form,
  InputGroup,
  Label,
  TextArea,
  TextField,
} from "@heroui/react";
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

  // Same bodyweight rules as the Set Bodyweight modal: empty clears,
  // positive finite sets, anything else (0/negatives/non-numeric) is
  // invalid and blocks saving.
  const parsedBodyweight = parseBodyweightInput(bodyweight);
  const isBodyweightInvalid = parsedBodyweight === null;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBodyweightInvalid) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const link = data.link === "" ? undefined : data.link.toString();
    const bio = data.bio === "" ? undefined : data.bio.toString();
    updateProfile({ link, bio, bodyweight: parsedBodyweight });
  };

  return (
    <PageContainer topNavbar={<Navbar />}>
      {isPending && <FullscreenSpinner />}
      {isSuccess && (
        <div className="flex w-full flex-col gap-2">
          <TypographyH2>Profile details</TypographyH2>

          <Form
            className="flex w-full flex-col gap-4"
            validationBehavior="aria"
            onSubmit={onSubmit}
          >
            <TextField isDisabled={!user}>
              <Label>Bio</Label>
              <TextArea
                variant="secondary"
                rows={3}
                name="bio"
                placeholder="Describe yourself"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </TextField>
            <TextField isDisabled={!user}>
              <Label>Link</Label>
              <InputGroup variant="secondary">
                <InputGroup.Prefix>
                  <span className="text-foreground/60 text-sm">https://</span>
                </InputGroup.Prefix>
                <InputGroup.Input
                  name="link"
                  placeholder="example.com"
                  type="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                />
              </InputGroup>
            </TextField>
            <TextField isDisabled={!user} isInvalid={isBodyweightInvalid}>
              <Label>Bodyweight (hidden)</Label>
              <InputGroup variant="secondary">
                {/* type="text" + inputMode, not type="number": browsers
                    sanitize a lone "-" in a number input to value "",
                    which parseBodyweightInput reads as "clear" instead
                    of invalid — matching the modal, which keeps the raw
                    "-" and flags it. */}
                <InputGroup.Input
                  name="bodyweight"
                  placeholder="Your bodyweight"
                  type="text"
                  inputMode="decimal"
                  value={bodyweight}
                  onChange={(e) => setBodyweight(e.target.value)}
                />
                <InputGroup.Suffix>
                  <span className="text-foreground/60 text-sm">kg</span>
                </InputGroup.Suffix>
              </InputGroup>
              {isBodyweightInvalid && (
                <FieldError>{BODYWEIGHT_ERROR_MESSAGE}</FieldError>
              )}
            </TextField>
            <Button
              isDisabled={
                isBodyweightInvalid ||
                ((user?.link ?? "") === link &&
                  (user?.bio ?? "") === bio &&
                  (user?.bodyweight ?? "").toString() === bodyweight)
              }
              variant="primary"
              type="submit"
              className="w-full"
            >
              Save
            </Button>
          </Form>
        </div>
      )}
    </PageContainer>
  );
}
