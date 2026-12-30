import { exerciseInitials } from "@/utils/workout/exercise-initials";
import { exerciseAvatarBackground } from "@/utils/workout/exercise-avatar-background";
import type { SupersetColor } from "@/utils/workout/superset";
import { Avatar, type AvatarProps } from "@heroui/react";

/**
 * Exercise avatar shared by workout posts, post details, the exercise
 * library, the routine editor and live workouts. Shows the custom
 * `imageURL` when set; otherwise falls back to a two-letter monogram
 * generated from the exercise name (see `exerciseInitials`), painted
 * over a gradient background hashed stably from those two letters
 * (see `exerciseAvatarBackground`), so the same exercise always gets
 * the same background.
 */
function isSupersetColor(
  color: AvatarProps["color"] | SupersetColor | undefined,
): color is SupersetColor {
  return (
    color === "superset-0" ||
    color === "superset-1" ||
    color === "superset-2" ||
    color === "superset-3" ||
    color === "superset-4"
  );
}

export default function ExerciseAvatar({
  name,
  imageURL,
  size,
  color,
  className,
}: {
  name: string;
  imageURL?: string;
  size?: AvatarProps["size"];
  // Superset slots use the fixed --superset-0..4 tokens; v3 Avatar
  // has no variants for them, so they are painted via the
  // `avatar--superset-N` class instead (see globals.css).
  color?: AvatarProps["color"] | SupersetColor;
  className?: string;
}) {
  const initials = exerciseInitials(name);
  const background = exerciseAvatarBackground(initials);
  const isSuperset = isSupersetColor(color);

  return (
    <Avatar
      size={size}
      color={isSuperset ? undefined : color}
      className={
        isSuperset ? `${className ?? ""} avatar--${color}`.trim() : className
      }
    >
      {imageURL && <Avatar.Image src={imageURL} alt={name} />}
      <Avatar.Fallback
        style={
          background
            ? {
                backgroundImage: background.scrim
                  ? `linear-gradient(rgb(0 0 0 / 0.2), rgb(0 0 0 / 0.2)), url(${background.src})`
                  : `url(${background.src})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                backgroundColor: "transparent",
                color: background.darkText ? "#18181b" : "#ffffff",
                textShadow: background.darkText
                  ? "0 1px 2px rgb(255 255 255 / 0.45)"
                  : "0 1px 2px rgb(0 0 0 / 0.35)",
              }
            : undefined
        }
      >
        {initials}
      </Avatar.Fallback>
    </Avatar>
  );
}
