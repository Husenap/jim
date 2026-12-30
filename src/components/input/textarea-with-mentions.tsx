"use client";

import { api } from "@/convex/_generated/api";
import { nameInitials } from "@/utils/name-initials";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Avatar, Label, TextArea, TextField } from "@heroui/react";
import { useMemo, useRef, useState } from "react";

const reMentionAtEnd = /@([a-zA-Z0-9_-]*)$/;

export interface TextareaWithMentionsProps {
  label?: string;
  name?: string;
  placeholder?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  minRows?: number;
  className?: string;
}

export default function TextareaWithMentions({
  label,
  name,
  placeholder,
  value: valueProp,
  onValueChange,
  minRows,
  className,
}: TextareaWithMentionsProps) {
  const value = useMemo(() => valueProp ?? "", [valueProp]);

  const currentMatch = useMemo(() => value.match(reMentionAtEnd), [value]);

  // Only search while an `@` mention is being typed; an empty query
  // would return all followees on every mount.
  const { data: rawUsers } = useQueryWithStatus(
    api.users.search,
    currentMatch ? { search: currentMatch[1] } : "skip",
  );
  // Derive from the query directly instead of mirroring it into state in an
  // effect. While loading, `rawUsers` is undefined, so the suggestions show
  // an empty list rather than the previous search's results.
  const users = rawUsers ?? [];

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const suggestionsVisible =
    currentMatch !== undefined && isFocused && !dismissed && users.length > 0;

  // Guarded: the search result can shrink below activeIndex on refetch.
  const activeUser =
    activeIndex !== null && activeIndex < users.length
      ? users[activeIndex]
      : undefined;

  const selectUser = (username: string) => {
    onValueChange?.(value.replace(reMentionAtEnd, `@${username} `));
    setActiveIndex(null);
    inputRef.current?.focus();
  };

  const textarea = (
    <TextArea
      variant="secondary"
      ref={inputRef}
      name={name}
      placeholder={placeholder}
      value={value}
      rows={minRows}
      className={className}
      aria-autocomplete="list"
      aria-expanded={suggestionsVisible}
      aria-controls={suggestionsVisible ? "mention-listbox" : undefined}
      aria-activedescendant={
        suggestionsVisible && activeUser
          ? `mention-option-${activeUser._id}`
          : undefined
      }
      onChange={(e) => {
        onValueChange?.(e.target.value);
        setActiveIndex(null);
        setDismissed(false);
      }}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      onKeyDown={(e) => {
        if (!suggestionsVisible) return;
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setActiveIndex((i) => (i === null ? 0 : (i + 1) % users.length));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setActiveIndex((i) =>
            i === null
              ? users.length - 1
              : (i - 1 + users.length) % users.length,
          );
        } else if (e.key === "Enter" && activeUser) {
          e.preventDefault();
          selectUser(activeUser.username);
        } else if (e.key === "Escape") {
          e.preventDefault();
          setDismissed(true);
          setActiveIndex(null);
        }
      }}
    />
  );

  return (
    <div className="relative">
      {label ? (
        <TextField>
          <Label>{label}</Label>
          {textarea}
        </TextField>
      ) : (
        textarea
      )}
      {suggestionsVisible && (
        <ul
          id="mention-listbox"
          role="listbox"
          aria-label="User suggestions"
          className="border-border bg-surface absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-md border p-1 shadow-lg"
        >
          {users.map((user, index) => (
            <li
              key={user._id}
              role="option"
              id={`mention-option-${user._id}`}
              aria-selected={activeIndex === index}
            >
              {/* Non-focusable option: keyboard selection goes through
                  aria-activedescendant + Enter in the textarea (focus
                  never leaves it, so blurring hides the listbox safely).
                  Mouse selection uses onMouseDown to beat the blur; the
                  trailing onClick is a no-op second call once the @query
                  has been replaced. */}
              <div
                className={`hover:bg-default/40 flex w-full cursor-pointer flex-row items-center gap-2 rounded-md p-2 text-left ${activeIndex === index ? "bg-default/40" : ""}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectUser(user.username);
                }}
                onClick={() => selectUser(user.username)}
              >
                <Avatar size="sm">
                  {user.imageURL && (
                    <Avatar.Image src={user.imageURL} alt={user.name} />
                  )}
                  <Avatar.Fallback>{nameInitials(user.name)}</Avatar.Fallback>
                </Avatar>
                <span className="flex flex-col items-start">
                  <span className="font-semibold">{user.name}</span>
                  <span className="text-foreground/60 text-sm">
                    @{user.username}
                  </span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
