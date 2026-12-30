import { usePostContext } from "@/components/post/post-context";
import { Avatar, Pressable } from "@heroui/react";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function WorkoutCommentsPreview() {
  const { workout, commentsDisclosure, currentUser } = usePostContext();

  if (!workout) return <></>;
  if (workout.comments.length <= 0) return <></>;

  return (
    <>
      <div className="flex w-full p-3">
        <Pressable onPress={commentsDisclosure.open}>
          <div
            role="button"
            aria-label={`View all ${workout.comments.length} comments`}
            className="focus-visible:outline-foreground flex cursor-pointer flex-col gap-2 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {workout.comments.slice(0, 2).map((comment) => (
              <div key={comment._id} className="flex flex-row gap-2">
                <Avatar size="sm">
                  {comment.author.imageURL && (
                    <Avatar.Image
                      src={comment.author.imageURL}
                      alt={comment.author.name}
                    />
                  )}
                  <Avatar.Fallback>
                    {initials(comment.author.name)}
                  </Avatar.Fallback>
                </Avatar>
                <span className="flex-1 pt-1">
                  <span className="pr-2 font-semibold">
                    {comment.author.name}
                  </span>
                  <span>{comment.text}</span>
                </span>
              </div>
            ))}
            <div className="flex flex-row gap-2">
              {currentUser && (
                <Avatar size="sm">
                  {currentUser.imageURL && (
                    <Avatar.Image
                      src={currentUser.imageURL}
                      alt={currentUser.name}
                    />
                  )}
                  <Avatar.Fallback>
                    {initials(currentUser.name)}
                  </Avatar.Fallback>
                </Avatar>
              )}
              <span className="text-foreground/70 pt-1">Write a comment…</span>
            </div>
          </div>
        </Pressable>
      </div>
    </>
  );
}
