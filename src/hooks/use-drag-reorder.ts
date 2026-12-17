"use client";

import { useEffect, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

/*
 * Drag-to-reorder for a vertical list, with no library.
 *
 * Built on Pointer Events, so one code path covers mouse, touch and pen.
 * Only the grip handle starts a drag (the rest of the card holds inputs).
 *
 * While dragging, nothing in the list actually moves: the dragged item
 * follows the pointer with a CSS transform, and `dropIndex` says where it
 * will land so the list can draw a line there. The real reorder happens
 * once, on release, through `onReorder(from, to)`.
 *
 * The same handle is keyboard-operable: focus it and press ArrowUp /
 * ArrowDown to move the item one place, through the same `onReorder`.
 */

type DragState = {
  from: number; // index of the item being dragged
  to: number; // index it will have after the drop
  offsetY: number; // how far it has moved from where it started (px)
};

export function useDragReorder(
  count: number,
  onReorder: (from: number, to: number) => void,
) {
  const [drag, setDrag] = useState<DragState | null>(null);

  // One DOM node per list item, so we can measure where each one is
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  // Pointer position (in page coordinates) when the drag started
  const startPageY = useRef(0);

  // Escape cancels a drag without moving anything
  useEffect(() => {
    if (!drag) return;
    function cancelOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setDrag(null);
    }
    window.addEventListener("keydown", cancelOnEscape);
    return () => window.removeEventListener("keydown", cancelOnEscape);
  }, [drag]);

  // Where would the dragged item land if dropped at this pointer height?
  // Answer: after every OTHER item whose middle is above the pointer.
  function targetIndex(from: number, clientY: number) {
    let to = 0;
    for (let i = 0; i < count; i++) {
      if (i === from) continue; // its own box moves with the pointer
      const box = itemRefs.current[i]?.getBoundingClientRect();
      if (box && clientY > box.top + box.height / 2) to++;
    }
    return to;
  }

  function getHandleProps(index: number) {
    return {
      onPointerDown(event: ReactPointerEvent<HTMLElement>) {
        // Main mouse button only; touch and pen report button 0 too
        if (event.button !== 0 || count < 2) return;
        event.preventDefault(); // no text selection while dragging

        // Keep getting move/up events even when the pointer leaves the handle
        event.currentTarget.setPointerCapture(event.pointerId);
        startPageY.current = event.clientY + window.scrollY;
        setDrag({ from: index, to: index, offsetY: 0 });
      },

      onPointerMove(event: ReactPointerEvent<HTMLElement>) {
        if (!drag) return;
        // Page coordinates, so scrolling mid-drag (mouse wheel) still lines up
        const offsetY = event.clientY + window.scrollY - startPageY.current;
        const to = targetIndex(drag.from, event.clientY);
        setDrag({ ...drag, to, offsetY });
      },

      onPointerUp(event: ReactPointerEvent<HTMLElement>) {
        if (!drag) return;
        // Measure again at the release point: `drag.to` can be one
        // pointermove behind if React has not re-rendered yet
        const to = targetIndex(drag.from, event.clientY);
        if (to !== drag.from) onReorder(drag.from, to);
        setDrag(null);
      },

      // The browser took the pointer away (e.g. a system gesture)
      onPointerCancel() {
        setDrag(null);
      },

      // Keyboard reordering: focus the handle, press ArrowUp / ArrowDown
      onKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
        const step =
          event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        const to = index + step;
        if (step === 0 || to < 0 || to >= count) return;

        event.preventDefault(); // don't scroll the page as well
        onReorder(index, to);

        // React moves the item's DOM node to its new place, and a moved
        // node can lose focus. Put focus back once React has re-rendered,
        // so the user can keep pressing the arrow key.
        const handle = event.currentTarget;
        requestAnimationFrame(() => handle.focus());
      },
    };
  }

  // Register an item's DOM node: <div ref={setItemRef(index)}>
  function setItemRef(index: number) {
    return (node: HTMLElement | null) => {
      itemRefs.current[index] = node;
    };
  }

  return {
    getHandleProps,
    setItemRef,
    draggingIndex: drag?.from ?? null,
    // null when a drop would leave the order unchanged
    dropIndex: drag && drag.to !== drag.from ? drag.to : null,
    dragOffsetY: drag?.offsetY ?? 0,
  };
}
