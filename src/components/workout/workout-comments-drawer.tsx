import BackButton from "@/components/back-button";
import DrawerPageContainer from "@/components/drawer-page-container";
import { usePostContext } from "@/components/post/post-context";
import WorkoutTitleDescription from "@/components/workout/workout-title-description";
import WorkoutUser from "@/components/workout/workout-user";
import { humanReadableTimeDiff } from "@/utils/time-diff";
import { nameInitials } from "@/utils/name-initials";
import { Avatar, Button, Drawer, Separator, TextArea } from "@heroui/react";
import { useState } from "react";

function CommentsTopNavbar() {
  const { commentsDisclosure } = usePostContext();
  return (
    <div className="grid grid-cols-3 items-center py-3">
      <BackButton onPress={commentsDisclosure.close} />
      <span className="text-center text-sm">{"Comments"}</span>
    </div>
  );
}

function CommentsBottomNavbar() {
  const { addComment } = usePostContext();
  const [text, setText] = useState("");
  return (
    <div className="flex flex-row items-center gap-2 py-3">
      <TextArea
        className="comment-input min-w-0 flex-1"
        rows={1}
        aria-label="Write a comment"
        placeholder="Write a comment…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button
        variant="tertiary"
        className="comment-post-button"
        onPress={() => {
          const trimmedText = text.trim();
          if (trimmedText.length > 0 && addComment) {
            addComment(trimmedText);
          }
          setText("");
        }}
      >
        Post
      </Button>
    </div>
  );
}

export default function WorkoutCommentsDrawer() {
  const { workout, commentsDisclosure } = usePostContext();
  if (!workout) return <></>;
  return (
    <Drawer state={commentsDisclosure}>
      <Drawer.Backdrop>
        <Drawer.Content placement="right">
          <Drawer.Dialog className="h-full w-full max-w-none p-0">
            <DrawerPageContainer
              topNavbar={<CommentsTopNavbar />}
              bottomNavbar={<CommentsBottomNavbar />}
            >
              <div className="flex w-full flex-row">
                <WorkoutUser />
              </div>
              <WorkoutTitleDescription />
              <div className="-mx-2">
                <Separator />
              </div>
              <div className="flex flex-col gap-4">
                {workout.comments.length === 0 && (
                  <p className="text-foreground/60 text-sm">
                    No comments yet. Be the first to comment.
                  </p>
                )}
                {workout.comments.map((comment) => (
                  <div key={comment._id} className="flex flex-row gap-2">
                    <Avatar size="md">
                      {comment.author.imageURL && (
                        <Avatar.Image
                          src={comment.author.imageURL}
                          alt={comment.author.name}
                        />
                      )}
                      <Avatar.Fallback>
                        {nameInitials(comment.author.name)}
                      </Avatar.Fallback>
                    </Avatar>
                    <div className="flex flex-1 flex-col">
                      <div className="flex w-full flex-row items-center justify-between">
                        <span className="font-semibold">
                          {comment.author.name}
                        </span>
                        <span className="text-foreground/70 text-sm">
                          {humanReadableTimeDiff({
                            startTime: comment._creationTime,
                          })}
                        </span>
                      </div>
                      <span>{comment.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </DrawerPageContainer>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
}
