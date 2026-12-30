import { usePostContext } from "@/components/post/post-context";
import { Avatar, AvatarGroup, Button } from "@heroui/react";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function WorkoutLikesAndComments() {
  const { workout, commentsDisclosure } = usePostContext();

  if (!workout) return <></>;

  return (
    <div className="flex flex-row items-center justify-between">
      <div className="flex flex-row items-center gap-2">
        <AvatarGroup max={3} size="sm">
          {workout.likers.map((l) => (
            <Avatar key={l._id}>
              {l.imageURL && <Avatar.Image src={l.imageURL} alt={l.name} />}
              <Avatar.Fallback>{initials(l.name)}</Avatar.Fallback>
            </Avatar>
          ))}
        </AvatarGroup>
        <span className="text-sm">{workout.likers.length} likes</span>
      </div>
      <Button
        variant="ghost"
        className="text-foreground h-auto px-0 py-0 text-sm"
        onPress={commentsDisclosure.open}
      >
        {workout.comments.length} comments
      </Button>
    </div>
  );
}
