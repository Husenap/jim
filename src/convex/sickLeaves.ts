import { mutation, query } from "@/convex/functions";
import { getCurrentUserOrThrow } from "@/convex/users";
import { v } from "convex/values";

export const create = mutation({
  args: {
    startTime: v.number(),
    endTime: v.number(),
  },
  handler: async (ctx, { startTime, endTime }) => {
    // Pure parameter validation before any DB read (including auth).
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
      throw new Error("startTime and endTime must be finite numbers");
    }
    // The caller sends both bounds at UTC midnight and the calendar
    // renders the stored end as inclusive, so endTime === startTime is
    // a single day, not an empty range.
    if (endTime < startTime) {
      throw new Error("endTime must not be before startTime");
    }
    // Looser than the picker (its min is the earliest stored date),
    // but a direct caller could store a range spanning billions of
    // days, which use-calendar expands one day at a time via
    // Interval.splitBy.
    if (startTime < Date.UTC(2020, 0, 1)) {
      throw new Error("startTime must not be before 2020-01-01");
    }
    if (endTime > Date.now()) {
      throw new Error("endTime must not be in the future");
    }
    const user = await getCurrentUserOrThrow(ctx);
    await ctx.table("sickLeaves").insert({
      startTime,
      endTime,
      userId: user._id,
    });
  },
});

export const remove = mutation({
  args: {
    id: v.id("sickLeaves"),
  },
  handler: async (ctx, { id }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const sickLeave = await ctx.table("sickLeaves").getX(id);
    if (sickLeave.userId !== user._id) {
      throw new Error("You're not the owner of this sick leave!");
    }
    await sickLeave.delete();
  },
});

export const get = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);
    const data = await user
      .edgeX("sickLeaves")
      .map(async ({ _id, startTime, endTime }) => ({
        id: _id,
        startTime,
        endTime,
      }));
    return data;
  },
});
