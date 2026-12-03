import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

function rubberband(overshoot: number, dimension: number, constant = 0.45): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function project(velocityPxPerSec: number, decelerationRate = 0.998): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * 1:1 horizontal pointer drag-to-dismiss hook with rubber-banding and momentum projection.
 */
export function useSwipeSheet(onDismiss: () => void) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const stateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    committed: boolean;
    width: number;
    samples: Array<{ x: number; t: number }>;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    committed: false,
    width: 440,
    samples: [],
  });

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (!target || event.button !== 0) return;
    if (target.closest('button, a, input, textarea, select, [role="button"], [role="switch"]')) return;

    const sheet = event.currentTarget.closest('[data-swipe-sheet="true"]') as HTMLElement | null;
    const width = sheet?.getBoundingClientRect().width || 440;

    stateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      committed: false,
      width,
      samples: [{ x: event.clientX, t: performance.now() }],
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const s = stateRef.current;
    if (s.pointerId !== event.pointerId) return;

    const dx = event.clientX - s.startX;
    const dy = event.clientY - s.startY;

    if (!s.committed) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        s.pointerId = null;
        return;
      }
      s.committed = true;
      setDragging(true);
    }

    const now = performance.now();
    s.samples.push({ x: event.clientX, t: now });
    if (s.samples.length > 6) s.samples.shift();

    setOffsetX(dx >= 0 ? dx : rubberband(dx, s.width));
  }, []);

  const finishDrag = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const s = stateRef.current;
    if (s.pointerId !== event.pointerId) return;
    s.pointerId = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (!s.committed) {
      setDragging(false);
      return;
    }

    const samples = s.samples;
    let velocityX = 0;
    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = Math.max(1, last.t - first.t);
      velocityX = ((last.x - first.x) / dt) * 1000;
    }

    const currentDx = event.clientX - s.startX;
    const projected = currentDx + project(velocityX, 0.998);
    setDragging(false);

    if (currentDx > 0 && (projected > 120 || currentDx > s.width * 0.34)) {
      setOffsetX(0);
      onDismiss();
    } else {
      setOffsetX(0);
    }
  }, [onDismiss]);

  return {
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
    sheetStyle: {
      transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
      transition: dragging ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
    },
  };
}
