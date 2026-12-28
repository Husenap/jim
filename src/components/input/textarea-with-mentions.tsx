"use client";

import { api } from "@/convex/_generated/api";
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

  const { data: rawUsers } = useQueryWithStatus(api.users.search, {
    search: currentMatch?.[1] ?? "",
  });
  // Derive from the query directly instead of mirroring it into state in an
  // effect. While loading, `rawUsers` is undefined, so the suggestions show
  // an empty list rather than the previous search's results.
  const users = rawUsers ?? [];

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  const textarea = (
    <TextArea
      variant="secondary"
      ref={inputRef}
      name={name}
      placeholder={placeholder}
      value={value}
      rows={minRows}
      className={className}
      onChange={(e) => onValueChange?.(e.target.value)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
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
      {currentMatch && isFocused && (
        <div className="border-border bg-surface absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-md border p-1 shadow-lg">
          {users.map((user) => (
            <button
              key={user._id}
              type="button"
              className="hover:bg-default/40 flex w-full flex-row items-center gap-2 rounded-md p-2 text-left"
              onMouseDown={(e) => {
                // Prevent the textarea from blurring before the selection
                // is applied.
                e.preventDefault();
                onValueChange?.(
                  value.replace(reMentionAtEnd, `@${user.username} `),
                );
                inputRef.current?.focus();
              }}
            >
              <Avatar size="sm">
                {user.imageURL && (
                  <Avatar.Image src={user.imageURL} alt={user.name} />
                )}
                <Avatar.Fallback>
                  {user.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part: string) => part[0])
                    .join("")
                    .toUpperCase()}
                </Avatar.Fallback>
              </Avatar>
              <span className="flex flex-col items-start">
                <span className="font-semibold">{user.name}</span>
                <span className="text-foreground/60 text-sm">
                  @{user.username}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
