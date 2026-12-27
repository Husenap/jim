import { auth } from "@clerk/nextjs/server";
import PageClient from "./page-client";

export default async function Page() {
  await auth.protect();
  return <PageClient />;
}
