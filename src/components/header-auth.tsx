"use client";

import { SignInButton } from "@clerk/react";
import { Button } from "@heroui/react";
import { LogIn } from "lucide-react";

export default function AuthButton() {
  return (
    <div className="flex flex-col items-center">
      <SignInButton>
        <Button
          variant="primary"
          size="md"
          className="shadow-lg shadow-black/30"
        >
          <LogIn className="size-4" />
          Sign In
        </Button>
      </SignInButton>
    </div>
  );
}
