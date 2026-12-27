import { auth } from "@clerk/nextjs/server";
import { Id } from "@/convex/_generated/dataModel";
import PageClient from "./page-client";

export default async function Page({
  params,
}: {
  params: Promise<{ routineId: Id<"routines"> }>;
}) {
  await auth.protect();
  return <PageClient params={params} />;
}
