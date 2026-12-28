"use client";

import { SignInButton } from "@clerk/react";
import { Button } from "@heroui/react";
import { LogIn } from "lucide-react";

export default function AuthButton() {
  return (
    <div className="flex flex-col items-center">
      <SignInButton>
        <Button variant="primary">
          <LogIn />
          Sign In
        </Button>
      </SignInButton>
    </div>
  );
}
