import Post from "@/components/post/post";
import WorkoutPost from "@/components/workout/workout-post";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Spinner } from "@heroui/react";
import { usePaginatedQuery } from "convex/react";
import { InView } from "react-intersection-observer";

export default function WorkoutFeed({
  userId,
  discovery,
}: {
  userId?: Id<"users">;
  discovery?: boolean;
}) {
  // paginatedWorkouts returns a terminal empty page (isDone: true) while
  // the Clerk token/user row is not ready yet, which usePaginatedQuery
  // reports as Exhausted with zero results. Gate the empty state on the
  // current user actually resolving so that cold-start page does not
  // flash "No workouts yet" before the real first page arrives.
  const { data: currentUser } = useQueryWithStatus(api.users.current);
  const itemsPerPage = 5;

  const { results, status, loadMore, isLoading } = usePaginatedQuery(
    api.workouts.paginatedWorkouts,
    { userId, discovery },
    {
      initialNumItems: itemsPerPage,
    },
  );

  return (
    <>
      {/* Callers wrap the feed in -mx-2 so post cards bleed to the
          edges; keep the empty-state text inside the gutter. */}
      {currentUser && results.length === 0 && status === "Exhausted" && (
        <p className="text-foreground/60 px-2 text-sm">
          No workouts yet. Follow someone to see their finished workouts here.
        </p>
      )}
      <div className="flex flex-col gap-4">
        {results.map(({ workout, user }, i) => (
          <Post
            key={workout._id + i}
            workoutDetails={{
              workout,
              user,
            }}
          >
            <WorkoutPost />
          </Post>
        ))}
      </div>

      {/* Always reserve the spinner's space so toggling it cannot shift
          the sentinel below. Keep InView mounted across loads too:
          remounting it on the isLoading toggle discarded the observer
          right when a load started, and the next mount could land with
          the sentinel just out of view so loadMore never fired. The
          rootMargin preloads the next page before the sentinel reaches
          the viewport edge. */}
      <div className="flex h-[72px] items-center justify-center">
        {isLoading && <Spinner size="lg" />}
      </div>
      <InView
        rootMargin="400px"
        onChange={(inView) =>
          inView && status === "CanLoadMore" && loadMore(itemsPerPage)
        }
      />
    </>
  );
}
