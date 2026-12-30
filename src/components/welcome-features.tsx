"use client";

import { SignInButton } from "@clerk/react";
import { Button, Card } from "@heroui/react";
import { ChartColumn, Eye, LogIn, Repeat2 } from "lucide-react";

const STEPS = [
  {
    icon: Repeat2,
    title: "Save a routine",
    description:
      "Name a routine, add the exercises you want, and group any into supersets. Start it from your workout hub whenever you are ready.",
  },
  {
    icon: Eye,
    title: "Log it as you train",
    description:
      "Start a routine or an empty workout. Enter reps and weight, mark sets done, and your followers see the session update live.",
  },
  {
    icon: ChartColumn,
    title: "Save and review",
    description:
      "Finish a workout to save it. Completed sets appear in your feed, and your calendar and stats update from finished workouts.",
  },
];

export default function WelcomeFeatures() {
  return (
    <section
      id="how-it-works"
      tabIndex={-1}
      className="bg-background focus-visible:outline-accent scroll-mt-4 px-5 py-16 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:py-20"
    >
      <div className="mx-auto w-full max-w-5xl">
        <h2 className="text-foreground text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          How Jim works
        </h2>
        <p className="text-muted mt-3 max-w-2xl text-pretty">
          Three steps, from a saved routine to a finished workout in your feed.
        </p>

        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, description }, index) => (
            <li key={title}>
              <Card className="h-full p-5">
                <Card.Content className="flex flex-col gap-3">
                  <span className="bg-accent/10 text-accent flex size-10 items-center justify-center rounded-lg">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-foreground text-lg font-semibold">
                    <span className="text-muted mr-2">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {title}
                  </h3>
                  <p className="text-muted text-sm leading-relaxed">
                    {description}
                  </p>
                </Card.Content>
              </Card>
            </li>
          ))}
        </ol>

        <div className="border-separator mt-12 flex flex-col items-start gap-4 border-t pt-10 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-foreground text-lg font-semibold text-balance">
            Ready to log your first workout?
          </p>
          <SignInButton>
            <Button variant="primary" size="lg">
              <LogIn className="size-5" aria-hidden="true" />
              Sign in to Jim
            </Button>
          </SignInButton>
        </div>
      </div>
    </section>
  );
}
