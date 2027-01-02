"use client";

import {
  SWIPE_DELETE_WIDTH,
  SWIPE_DIRECTION_THRESHOLD,
  SWIPE_SPRING_DAMPING,
  SWIPE_SPRING_STIFFNESS,
  chooseSwipeTarget,
  releaseVelocity,
  rubberBandOffset,
  springStep,
  type SpringState,
} from "@/utils/swipe";
import { Trash2 } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

type Sample = { x: number; t: number };

/**
 * A set row that swipes left (owner only) to reveal a Delete action
 * behind it, iOS-style. The foreground row tracks the pointer 1:1 and
 * settles with a velocity-carrying spring; reduced-motion users get an
 * instant snap instead. Non-owner rows render plainly, unchanged.
 */
export default function SwipeableSetRow({
  isSwipeable,
  gridTemplateColumns,
  done,
  rowIndex,
  deleteLabel,
  onDelete,
  children,
}: {
  isSwipeable: boolean;
  gridTemplateColumns: string;
  done: boolean;
  rowIndex: number;
  deleteLabel: string;
  onDelete: () => void;
  children: ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const foregroundRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startOffsetRef = useRef(0);
  const activeRef = useRef(false);
  const cancelledRef = useRef(false);
  const samplesRef = useRef<Sample[]>([]);
  const swipedAtRef = useRef(0);
  const prevRowIndexRef = useRef(rowIndex);

  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => () => stopSpring(), []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) =>
      setPrefersReducedMotion(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function stopSpring() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }

  function applyOffset(offset: number) {
    offsetRef.current = offset;
    const foreground = foregroundRef.current;
    if (!foreground) return;
    foreground.style.transform = `translateX(${offset}px)`;
    foreground.style.boxShadow =
      offset !== 0 ? "-2px 0 8px rgb(0 0 0 / 0.15)" : "";
  }

  function settle(target: number, velocity: number) {
    setIsOpen(target === -SWIPE_DELETE_WIDTH);
    if (prefersReducedMotion) {
      applyOffset(target);
      return;
    }
    stopSpring();
    let state: SpringState = { offset: offsetRef.current, velocity };
    let lastTime: number | null = null;
    const tick = (time: number) => {
      const dt = lastTime === null ? 1 / 60 : (time - lastTime) / 1000;
      lastTime = time;
      const next = springStep(
        state,
        target,
        dt,
        SWIPE_SPRING_STIFFNESS,
        SWIPE_SPRING_DAMPING,
      );
      state = next;
      applyOffset(next.offset);
      if (!next.settled) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function closeRow() {
    stopSpring();
    pointerIdRef.current = null;
    activeRef.current = false;
    cancelledRef.current = false;
    setIsDragging(false);
    setIsOpen(false);
    applyOffset(0);
  }

  // Sets have no stable id, so rows are keyed by index and a removal
  // reuses this instance for the next set. Close before deleting (see
  // the Delete button) so the reused instance starts closed; also
  // re-close if an earlier set's removal shifts this row's index.
  useEffect(() => {
    if (prevRowIndexRef.current !== rowIndex) {
      prevRowIndexRef.current = rowIndex;
      closeRow();
    }
    // closeRow only touches refs/DOM and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowIndex]);

  function handleDelete() {
    closeRow();
    onDelete();
  }

  function releasePointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointerIdRef.current !== event.pointerId) return;
    try {
      wrapperRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer already released; nothing to do.
    }
    pointerIdRef.current = null;
  }

  function endGesture(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointerIdRef.current !== event.pointerId) return;
    const wasActive = activeRef.current;
    releasePointer(event);
    pointerIdRef.current = null;
    activeRef.current = false;
    cancelledRef.current = false;
    setIsDragging(false);
    if (!wasActive) return;
    swipedAtRef.current = Date.now();
    const velocity = releaseVelocity(samplesRef.current);
    settle(
      chooseSwipeTarget(offsetRef.current, velocity, SWIPE_DELETE_WIDTH),
      velocity,
    );
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isSwipeable || event.button !== 0) return;
    const target = event.target as HTMLElement;
    // Pressables (set indicator, previous-value copy, done checkbox)
    // keep their own taps; inputs and plain surface start a swipe.
    // A drag from an input only takes over past the horizontal
    // threshold (see onPointerMove), so taps still focus it, typing
    // is untouched, and vertical scrolls still cancel.
    if (
      target.closest(
        "button, [role='button'], [role='checkbox'], label, select, textarea",
      )
    ) {
      return;
    }
    stopSpring();
    pointerIdRef.current = event.pointerId;
    startXRef.current = event.clientX;
    startYRef.current = event.clientY;
    startOffsetRef.current = offsetRef.current;
    samplesRef.current = [{ x: event.clientX, t: performance.now() }];
    activeRef.current = false;
    cancelledRef.current = false;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointerIdRef.current !== event.pointerId || cancelledRef.current) {
      return;
    }
    const dx = event.clientX - startXRef.current;
    const dy = event.clientY - startYRef.current;
    if (!activeRef.current) {
      if (
        Math.abs(dy) >= SWIPE_DIRECTION_THRESHOLD &&
        Math.abs(dy) > Math.abs(dx)
      ) {
        cancelledRef.current = true;
        return;
      }
      if (
        Math.abs(dx) < SWIPE_DIRECTION_THRESHOLD ||
        Math.abs(dx) <= Math.abs(dy)
      ) {
        return;
      }
      activeRef.current = true;
      setIsDragging(true);
      // Drop any text selection a drag starting on an input began
      // before the threshold was crossed.
      window.getSelection()?.removeAllRanges();
      try {
        wrapperRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // Capture is best-effort; pointermove tracking still applies.
      }
    }
    samplesRef.current.push({ x: event.clientX, t: performance.now() });
    if (samplesRef.current.length > 10) samplesRef.current.shift();
    applyOffset(
      rubberBandOffset(startOffsetRef.current + dx, SWIPE_DELETE_WIDTH),
    );
  }

  // A swipe that ends over a cell must not also fire that cell's press.
  function onClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (Date.now() - swipedAtRef.current < 100) {
      swipedAtRef.current = 0;
      event.preventDefault();
      event.stopPropagation();
    }
  }

  if (!isSwipeable) {
    return (
      <div
        role="row"
        className={`grid ${done ? "bg-[color-mix(in_oklab,var(--completion)_40%,var(--background))] dark:bg-[color-mix(in_oklab,var(--completion)_55%,var(--background))]" : "bg-background"}`}
        style={{ gridTemplateColumns }}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`relative touch-pan-y ${isDragging ? "select-none" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      // Block HTML5 drag-and-drop of selected text: dragging from a
      // focused input (whose contents autoSelect selects) would start
      // a native text drag and swallow the pointermove events the
      // swipe tracks.
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={onClickCapture}
    >
      {(isOpen || isDragging) && (
        <div
          className="absolute inset-y-0 right-0 z-0"
          style={{ width: SWIPE_DELETE_WIDTH }}
        >
          <button
            type="button"
            aria-label={deleteLabel}
            onClick={handleDelete}
            className="bg-danger text-danger-foreground flex h-full w-full touch-none items-center justify-center gap-2 text-base font-semibold"
          >
            <Trash2 aria-hidden="true" /> Delete
          </button>
        </div>
      )}
      <div
        ref={foregroundRef}
        role="row"
        data-swipe-open={isOpen}
        className={`relative z-10 grid touch-pan-y will-change-transform ${
          done
            ? "bg-[color-mix(in_oklab,var(--completion)_40%,var(--background))] dark:bg-[color-mix(in_oklab,var(--completion)_55%,var(--background))]"
            : "bg-background"
        }`}
        style={{ gridTemplateColumns, transform: "translateX(0px)" }}
      >
        {children}
      </div>
    </div>
  );
}
