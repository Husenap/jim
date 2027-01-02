import {
  defineEnt,
  defineEntFromTable,
  defineEntSchema,
  getEntDefinitions,
} from "convex-ents";
import { migrationsTable } from "convex-helpers/server/migrations";
import type { PushSubscription } from "@/convex/types";
import { Infer, v, Validator } from "convex/values";

export const EquipmentValidator = v.union(
  v.literal("none"),
  v.literal("barbell"),
  v.literal("cable"),
  v.literal("dumbbell"),
  v.literal("high bar"),
  v.literal("kettlebell"),
  v.literal("machine"),
  v.literal("parallettes"),
  v.literal("plate"),
  v.literal("resistance band"),
  v.literal("suspension band"),
  v.literal("other"),
);
export type Equipment = Infer<typeof EquipmentValidator>;

export const MuscleGroupValidator = v.union(
  v.literal("abdominals"),
  v.literal("abductors"),
  v.literal("adductors"),
  v.literal("biceps"),
  v.literal("calves"),
  v.literal("cardio"),
  v.literal("chest"),
  v.literal("lower chest"),
  v.literal("upper chest"),
  v.literal("forearms"),
  v.literal("fullbody"),
  v.literal("glutes"),
  v.literal("hamstrings"),
  v.literal("lats"),
  v.literal("lower back"),
  v.literal("upper back"),
  v.literal("neck"),
  v.literal("quadriceps"),
  v.literal("shoulders"),
  v.literal("front delts"),
  v.literal("side delts"),
  v.literal("rear delts"),
  v.literal("traps"),
  v.literal("triceps"),
  v.literal("other"),
);
export type MuscleGroup = Infer<typeof MuscleGroupValidator>;

export const ExerciseTypeValidator = v.union(
  v.literal("weight & reps"),
  v.literal("bodyweight reps"),
  v.literal("weighted bodyweight"),
  v.literal("assisted bodyweight"),
);
export type ExerciseType = Infer<typeof ExerciseTypeValidator>;

export const WeightedMuscleGroupValidator = v.object({
  muscleGroup: MuscleGroupValidator,
  weight: v.number(),
});
export type WeightedMuscleGroup = Infer<typeof WeightedMuscleGroupValidator>;

export const ExerciseFields = {
  name: v.string(),
  imageURL: v.optional(v.string()),
  equipment: EquipmentValidator,
  muscleGroups: v.array(WeightedMuscleGroupValidator),
  exerciseType: ExerciseTypeValidator,
  bodyweightFactor: v.optional(v.number()),
};
export const ExerciseFieldsValidator = v.object(ExerciseFields);
export type ExerciseFieldsType = Infer<typeof ExerciseFieldsValidator>;

export const SetTypeValidator = v.union(
  v.literal("normal"),
  v.literal("warmup"),
  v.literal("failure"),
  v.literal("drop"),
);
export type SetType = Infer<typeof SetTypeValidator>;

export const SetDataValidator = v.object({
  type: SetTypeValidator,
  reps: v.optional(v.number()),
  weight: v.optional(v.number()),
  done: v.boolean(),
});
export type SetDataType = Infer<typeof SetDataValidator>;

export const ExerciseSetValidator = v.object({
  exercise: v.id("immutableExercises"),
  note: v.optional(v.string()),
  sets: v.array(SetDataValidator),
  superset: v.optional(v.number()),
});
export type ExerciseSetType = Infer<typeof ExerciseSetValidator>;

export const RoutineExerciseDataValidator = v.object({
  superset: v.optional(v.number()),
});
export type RoutineExerciseData = Infer<typeof RoutineExerciseDataValidator>;

/** Structural shape of a push subscription. Runtime depth (https
 * endpoint, base64url key lengths, finite expirationTime) is enforced
 * separately by `assertSubscriptionShape` in pushNotifications.ts. */
export const PushSubscriptionValidator = v.object({
  endpoint: v.string(),
  expirationTime: v.optional(v.union(v.null(), v.number())),
  keys: v.object({
    p256dh: v.string(),
    auth: v.string(),
  }),
});

export const PushSubscriptionWithUserValidator = v.object({
  endpoint: v.string(),
  expirationTime: v.optional(v.union(v.null(), v.number())),
  keys: v.object({
    p256dh: v.string(),
    auth: v.string(),
  }),
  userId: v.id("users"),
});

const schema = defineEntSchema({
  migrations: defineEntFromTable(migrationsTable),

  users: defineEnt({
    name: v.string(),
    imageURL: v.optional(v.string()),
    bio: v.optional(v.string()),
    link: v.optional(v.string()),
    bodyweight: v.optional(v.number()),
  })
    // Clerk usernames are optional and `upsertFromClerk` defaults a
    // missing one to "", so `username` must stay non-unique: a unique
    // constraint would collide on the second username-less user.
    .field("username", v.string())
    // `externalId` is always present and the Clerk upsert looks the row
    // up by it first, so duplicates here are never legitimate.
    .field("externalId", v.string(), { unique: true })
    // Deliberately `v.any()`: legacy rows may hold malformed entries
    // predating the shape check, and a strict field validator would make
    // any patch to the user row (including the cleanup that removes
    // them) fail validation. Function args use the real
    // PushSubscriptionValidator instead.
    .field(
      "pushSubscriptions",
      v.array(v.any() as Validator<PushSubscription>),
      { default: [] },
    )
    // The `externalId` index is created by the `unique` field above.
    .index("username", ["username"])
    .searchIndex("search_username", { searchField: "username" })
    .searchIndex("search_name", { searchField: "name" })
    .edges("followers", { to: "users", inverse: "followees" })
    .edges("exercises", { ref: "ownerId" })
    .edges("routines", { ref: "ownerId" })
    .edges("workouts", { ref: true })
    .edges("comments", { ref: "authorId" })
    .edges("likedWorkouts", {
      to: "workouts",
      field: "likedWorkoutsId",
      table: "users_to_workouts_likers",
    })
    .edges("sickLeaves", { ref: true })
    .edge("activeWorkout", { ref: true })
    .edges("pastExerciseSets", { to: "pastExerciseSets", ref: true }),

  routines: defineEnt({
    name: v.string(),
    exercises: v.array(v.id("exercises")),
    exercisesData: v.optional(v.array(RoutineExerciseDataValidator)),
  }).edge("user", { to: "users", field: "ownerId" }),

  exercises: defineEnt(ExerciseFields).edge("user", {
    to: "users",
    field: "ownerId",
    optional: true,
  }),

  immutableExercises: defineEnt({
    refCount: v.number(),
  })
    // One row per distinct exercise snapshot: `createOrTake` dedups on
    // this, and the unique check makes a raced second insert fail
    // instead of splitting the refcount across two rows.
    .field("exercise", ExerciseFieldsValidator, { unique: true }),

  workouts: defineEnt({
    title: v.string(),
    description: v.optional(v.string()),
    exercises: v.array(ExerciseSetValidator),
    bodyweight: v.optional(v.number()),
    startTime: v.number(),
    endTime: v.number(),
  })
    .edge("user")
    .edges("comments", { ref: "workoutId" })
    .edges("likers", {
      to: "users",
      field: "likersId",
      table: "users_to_workouts_likers",
    })
    .index("by_start_time", ["startTime"])
    .index("by_user_start_time", ["userId", "startTime"]),

  activeWorkouts: defineEnt({
    title: v.string(),
    exercises: v.array(ExerciseSetValidator),
    bodyweight: v.optional(v.number()),
  }).edge("user"),

  pastExerciseSets: defineEnt({
    ...ExerciseSetValidator.fields,
  })
    .edge("user", { to: "users", field: "userId" })
    .index("by_user_exercise", ["userId", "exercise"]),

  comments: defineEnt({
    text: v.string(),
  })
    .edge("author", { to: "users", field: "authorId" })
    .edge("workout", { to: "workouts", field: "workoutId" }),

  sickLeaves: defineEnt({
    startTime: v.number(),
    endTime: v.number(),
  }).edge("user"),

  // Idempotency markers for Clerk webhook deliveries (svix-id). Inserted
  // in the same transaction as the upsert/delete they guard, so a failed
  // apply rolls the marker back and Clerk's retry can still take effect.
  webhookEvents: defineEnt({
    eventId: v.string(),
    type: v.string(),
  }).index("eventId", ["eventId"]),
});

export default schema;

export const entDefinitions = getEntDefinitions(schema);
