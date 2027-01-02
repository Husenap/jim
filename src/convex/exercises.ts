import { mutation, query } from "@/convex/functions";
import {
  EquipmentValidator,
  ExerciseTypeValidator,
  WeightedMuscleGroupValidator,
} from "@/convex/schema";
import { getCurrentUser, getCurrentUserOrThrow } from "@/convex/users";
import { v } from "convex/values";

export const builtin = query({
  args: {},
  handler: async (ctx) => {
    return ctx
      .table("exercises", "ownerId", (q) => q.eq("ownerId", undefined))
      .docs();
  },
});

export const custom = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];

    return user.edge("exercises").docs();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    equipment: EquipmentValidator,
    muscleGroups: v.array(WeightedMuscleGroupValidator),
    exerciseType: ExerciseTypeValidator,
    bodyweightFactor: v.optional(v.number()),
  },
  handler: async (
    ctx,
    { name, equipment, muscleGroups, exerciseType, bodyweightFactor },
  ) => {
    // Pure parameter validation before any DB read (including auth).
    const trimmedName = name.trim();
    if (trimmedName === "") {
      throw new Error("Exercise name must not be empty");
    }
    if (muscleGroups.length === 0) {
      throw new Error("Exercise must have at least one muscle group");
    }
    if (
      bodyweightFactor !== undefined &&
      (!Number.isFinite(bodyweightFactor) ||
        bodyweightFactor < 0.05 ||
        bodyweightFactor > 1)
    ) {
      throw new Error(
        "bodyweightFactor must be a finite number between 0.05 and 1",
      );
    }
    for (const { weight } of muscleGroups) {
      if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
        throw new Error(
          "muscleGroups weight must be a finite number between 0 and 1",
        );
      }
    }
    const user = await getCurrentUserOrThrow(ctx);
    return ctx.table("exercises").insert({
      name: trimmedName,
      equipment,
      muscleGroups,
      ownerId: user._id,
      exerciseType,
      bodyweightFactor,
    });
  },
});
