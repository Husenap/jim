"use client";

import { api } from "@/convex/_generated/api";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import {
  FreeSoloPopover,
  Listbox,
  ListboxItem,
  ScrollShadow,
  Textarea,
  TextAreaProps,
  User,
} from "@heroui/react";
import { AnimatePresence } from "framer-motion";
import { RefObject, useMemo, useRef, useState } from "react";

const reMentionAtEnd = /@([a-zA-Z0-9_-]*)$/;

export default function TextareaWithMentions(props: TextAreaProps) {
  const value = useMemo(() => {
    return props.value ?? "";
  }, [props.value]);

  const currentMatch = useMemo(() => {
    return value.match(reMentionAtEnd);
  }, [value]);

  const { data: rawUsers } = useQueryWithStatus(api.users.search, {
    search: currentMatch?.[1] ?? "",
  });
  // Derive from the query directly instead of mirroring it into state in an
  // effect. While loading, `rawUsers` is undefined, so the popover shows an
  // empty list rather than the previous search's results.
  const users = rawUsers ?? [];

  const inputWrapperRef = useRef<HTMLDivElement>(null);
  const listBoxRef = useRef<HTMLUListElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [focus, setFocus] = useState(false);

  return (
    <>
      <AnimatePresence>
        {currentMatch && focus && (
          <>
            <FreeSoloPopover
              ref={popoverRef}
              // Pass the ref objects themselves and let the popover read
              // `.current`; reading `.current` during render is not allowed
              // and the popover only opens after the textarea is focused,
              // so the refs are populated by then.
              triggerRef={inputWrapperRef as RefObject<HTMLElement>}
              scrollRef={listBoxRef as RefObject<HTMLElement>}
              triggerType="listbox"
              placement="bottom-start"
              disableDialogFocus
              isOpen={currentMatch && focus}
              shouldCloseOnBlur={false}
              shouldCloseOnScroll={false}
              classNames={{
                content: "p-1",
              }}
            >
              <ScrollShadow className="max-h-64" orientation="vertical">
                <Listbox
                  shouldHighlightOnFocus={false}
                  ref={listBoxRef}
                  className="m-0 p-0"
                  items={[...(users ?? [])]}
                >
                  {(user) => (
                    <ListboxItem
                      key={user.username}
                      onPress={() => {
                        props.onValueChange?.(
                          value.replace(reMentionAtEnd, `@${user.username} `),
                        );
                        inputRef.current?.focus();
                      }}
                    >
                      <User
                        avatarProps={{
                          src: user.imageURL,
                          size: "sm",
                        }}
                        name={user.name}
                        description={`@${user.username}`}
                      />
                    </ListboxItem>
                  )}
                </Listbox>
              </ScrollShadow>
            </FreeSoloPopover>
          </>
        )}
      </AnimatePresence>

      <Textarea
        wrapperRef={inputWrapperRef}
        ref={inputRef}
        {...props}
        onFocusChange={setFocus}
      />
    </>
  );
}
