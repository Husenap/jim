import { auth } from "@clerk/nextjs/server";
import { Id } from "@/convex/_generated/dataModel";
import PageClient from "./page-client";

export default async function Page({
  params,
}: {
  params: Promise<{ username: Id<"users"> }>;
}) {
  await auth.protect();
  return <PageClient params={params} />;
}
