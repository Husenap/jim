"use client";

import { SignInButton } from "@clerk/react";
import { Button } from "@heroui/react";
import Image from "next/image";
import Link from "next/link";
import { ChartColumn, ChevronDown, Eye, LogIn, Repeat2 } from "lucide-react";

const FEATURES = [
  {
    icon: Eye,
    title: "Live",
    description:
      "People who follow you can see a workout while it is in progress.",
  },
  {
    icon: Repeat2,
    title: "Routines",
    description: "Save a set of exercises and start it again in one tap.",
  },
  {
    icon: ChartColumn,
    title: "Progress",
    description: "Finished workouts show up in your feed, calendar, and stats.",
  },
];

export default function Hero() {
  return (
    <section className="relative flex min-h-svh w-full flex-col overflow-hidden bg-black text-white">
      <Image
        src="/hero.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
      />
      {/* Dark scrims keep the photo vivid and the copy legible in both themes. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/25 to-black/85"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/60 to-transparent"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-end px-5 pt-28 pb-10 sm:pb-14">
        <div className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide text-white/90 backdrop-blur-sm">
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-red-500 motion-safe:animate-pulse"
            />
            Live workouts for people who follow you
          </p>

          <h1 className="text-5xl leading-[1.02] font-bold tracking-tight text-balance sm:text-6xl lg:text-7xl">
            Log every set.
            <br />
            Share every session.
          </h1>

          <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-white/80 sm:text-xl">
            Build routines, record reps and weights as you train, and let the
            people who follow you see your workout while it happens.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <SignInButton>
              <Button variant="primary" size="lg" className="w-full sm:w-auto">
                <LogIn className="size-5" aria-hidden="true" />
                Sign in to Jim
              </Button>
            </SignInButton>
            <Link
              href="#how-it-works"
              onClick={(e) => {
                const target = document.getElementById("how-it-works");
                if (!target) return;
                // A same-hash click is a no-op for Link/browser fragment
                // navigation, so scroll explicitly on every click.
                // Let modifier/middle clicks open a new tab as usual.
                if (
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey ||
                  e.button !== 0
                ) {
                  return;
                }
                e.preventDefault();
                target.scrollIntoView({
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                  ).matches
                    ? "auto"
                    : "smooth",
                  block: "start",
                });
                // preventDefault also skips fragment navigation's focus move;
                // focus the target so keyboard/screen-reader users land there.
                target.focus({ preventScroll: true });
                if (window.location.hash !== "#how-it-works") {
                  window.history.pushState(null, "", "#how-it-works");
                }
              }}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/40 bg-white/10 px-5 text-base font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
            >
              See how it works
              <ChevronDown className="size-5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <dl className="mt-12 grid grid-cols-3 gap-4 border-t border-white/20 pt-6 sm:gap-6">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div key={title} className="min-w-0">
              <dt className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                {title}
              </dt>
              <dd className="mt-2 hidden text-sm leading-relaxed text-white/70 sm:block">
                {description}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
