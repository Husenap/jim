const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "with",
  "for",
  "of",
  "to",
  "on",
  "in",
  "at",
  "by",
  "or",
  "per",
]);

function firstLetter(token: string): string {
  return token.match(/\p{L}/u)?.[0]?.toUpperCase() ?? "";
}

/**
 * Two-letter monogram for an exercise name, used as the avatar fallback
 * when the exercise has no custom `imageURL`: the first letter of the
 * first two meaningful words ("Bench Press (Barbell)" -> "BP",
 * "Lat pull down" -> "LP", "Pull-Up" -> "PU"). A single-word name
 * contributes its first two letters ("Deadlift" -> "DE"). Stop words
 * ("the", "with", ...) and number-only tokens are skipped when
 * meaningful words remain. Returns "?" for names without any letters
 * (e.g. "42"), so the avatar fallback is never blank.
 */
export function exerciseInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return "?";
  const meaningful = words.filter(
    (word) => !STOP_WORDS.has(word.toLowerCase()) && /\p{L}/u.test(word),
  );
  const picked = meaningful.length > 0 ? meaningful : words;
  const result =
    picked.length >= 2
      ? firstLetter(picked[0]) + firstLetter(picked[1])
      : picked[0]
          .replace(/[^\p{L}]/gu, "")
          .slice(0, 2)
          .toUpperCase();
  return result === "" ? "?" : result;
}
