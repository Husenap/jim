import HeaderAuth from "@/components/header-auth";
import Hero from "@/components/hero";
import WelcomeFeatures from "@/components/welcome-features";
import Image from "next/image";
import Link from "next/link";

export default async function Home() {
  return (
    <main className="bg-background relative flex min-h-svh flex-col">
      <nav className="absolute inset-x-0 top-0 z-20 text-white">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-5 text-sm">
          <div className="flex items-center gap-5 font-semibold">
            <Link
              href={"/"}
              className="flex min-h-11 flex-row items-center gap-2"
              aria-label="Jim home"
            >
              <Image
                src="/favicon.ico"
                alt=""
                className="rounded-full"
                width={40}
                height={40}
              />
              Jim
            </Link>
          </div>
          <HeaderAuth />
        </div>
      </nav>

      <Hero />
      <WelcomeFeatures />
    </main>
  );
}
