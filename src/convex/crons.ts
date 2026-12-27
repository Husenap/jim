import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "prune stale webhook idempotency markers",
  { hourUTC: 3, minuteUTC: 0 },
  internal.users.pruneWebhookEvents,
  {},
);

export default crons;
