/**
 * Gradient backgrounds for imageless exercise avatars. The images are the
 * 14 gradient avatars published on the HeroUI CDN
 * (`heroui-assets.nyc3.cdn.digitaloceanspaces.com/avatars/*.jpg`),
 * copied locally into `public/avatars/` so they are served same-origin.
 */
export const EXERCISE_AVATAR_BACKGROUNDS = [
  { name: "blue", src: "/avatars/blue.jpg", darkText: false },
  { name: "green", src: "/avatars/green.jpg", darkText: false },
  { name: "purple", src: "/avatars/purple.jpg", darkText: false },
  { name: "orange", src: "/avatars/orange.jpg", darkText: false },
  { name: "red", src: "/avatars/red.jpg", darkText: false },
  { name: "black", src: "/avatars/black.jpg", darkText: false },
  { name: "white", src: "/avatars/white.jpg", darkText: true },
  { name: "emerald", src: "/avatars/emerald.jpg", darkText: false },
  { name: "sky", src: "/avatars/sky.jpg", darkText: false },
  { name: "indigo", src: "/avatars/indigo.jpg", darkText: false },
  { name: "rose", src: "/avatars/rose.jpg", darkText: false },
  { name: "blue-dark", src: "/avatars/blue-dark.jpg", darkText: false },
  { name: "blue-light", src: "/avatars/blue-light.jpg", darkText: true },
  { name: "green-dark", src: "/avatars/green-dark.jpg", darkText: false },
] as const;

export type ExerciseAvatarBackground =
  (typeof EXERCISE_AVATAR_BACKGROUNDS)[number];

/**
 * Stable index into `EXERCISE_AVATAR_BACKGROUNDS` for a two-letter
 * monogram, via FNV-1a over the upper-cased initials. The same initials
 * always map to the same background, on every render and every device.
 */
export function exerciseAvatarBackgroundIndex(initials: string): number {
  const normalized = initials.trim().toUpperCase();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % EXERCISE_AVATAR_BACKGROUNDS.length;
}

/**
 * Background for a two-letter monogram, or `null` when the monogram is
 * empty (no letters to hash — the caller renders a plain fallback).
 */
export function exerciseAvatarBackground(
  initials: string,
): ExerciseAvatarBackground | null {
  if (initials.trim() === "") return null;
  return EXERCISE_AVATAR_BACKGROUNDS[exerciseAvatarBackgroundIndex(initials)];
}
