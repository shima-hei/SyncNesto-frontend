"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import {
  fitScreenView,
  readScreenViewport,
  revealScreenBounds,
  zoomAround,
  type Bounds,
  type Point,
  type Viewport,
} from "../../lib/screen-viewport";

const initialView: Viewport = { x: 0, y: 0, zoom: 1 };
type Area = { width: number; height: number };

export function useDiagramViewport(
  element: RefObject<HTMLDivElement | null>,
  projectId: number,
  scope: string,
  bounds: Bounds | undefined,
  measured: boolean,
  trackpad: boolean,
  inspectorOpen: boolean,
) {
  const [stored, save] = useScreenViewPreference<string>(
    projectId,
    `viewport-center:${scope}`,
    "",
  );
  const [view, setView] = useState(initialView);
  const current = useRef(initialView);
  const area = useRef<Area>({ width: 0, height: 0 });
  const previousInspectorOpen = useRef(inspectorOpen);
  const initialized = useRef(false);
  const [ready, setReady] = useState(false);
  const pending = useRef<Viewport | null>(null);
  const interactionRevision = useRef(0);
  const frame = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSave = useRef(save);
  useLayoutEffect(() => {
    lastSave.current = save;
  }, [save]);

  const persistPending = useCallback(() => {
    const saved = pending.current;
    if (!saved) return;
    lastSave.current(
      JSON.stringify({
        x: (area.current.width / 2 - saved.x) / saved.zoom,
        y: (area.current.height / 2 - saved.y) / saved.zoom,
        zoom: saved.zoom,
      }),
    );
    pending.current = null;
  }, []);
  const apply = useCallback(
    (next: Viewport, persist = false) => {
      current.current = next;
      setView(next);
      if (!persist) return;
      pending.current = next;
      clearTimeout(timer.current);
      timer.current = setTimeout(persistPending, 220);
    },
    [persistPending],
  );
  const applyInteraction = useCallback(
    (next: Viewport) => {
      interactionRevision.current++;
      apply(next, true);
    },
    [apply],
  );

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(timer.current);
      persistPending();
    },
    [persistPending],
  );

  const measure = useCallback(
    (canvas: HTMLDivElement | null) => {
      if (!canvas) return;
      const next = { width: canvas.clientWidth, height: canvas.clientHeight };
      if (!next.width || !next.height) return;
      const previous = area.current;
      const inspectorChanged = previousInspectorOpen.current !== inspectorOpen;
      previousInspectorOpen.current = inspectorOpen;
      area.current = next;
      if (
        initialized.current &&
        previous.width &&
        previous.height &&
        (next.width !== previous.width || next.height !== previous.height)
      ) {
        const position = current.current;
        apply(
          {
            ...position,
            // Opening details must not move the node under a pointer mid-click.
            x: inspectorChanged
              ? position.x
              : position.x + (next.width - previous.width) / 2,
            y: position.y + (next.height - previous.height) / 2,
          },
          pending.current !== null,
        );
      }
    },
    [apply, inspectorOpen],
  );
  useLayoutEffect(() => {
    const canvas = element.current;
    if (!projectId || !canvas) return;
    measure(canvas);
    const observer = new ResizeObserver(() => measure(canvas));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [element, measure, projectId]);

  useLayoutEffect(() => {
    if (initialized.current || !projectId || !measured || !area.current.width)
      return;
    initialized.current = true;
    const center = readScreenViewport(stored);
    const cached = center && {
      x: area.current.width / 2 - center.x * center.zoom,
      y: area.current.height / 2 - center.y * center.zoom,
      zoom: center.zoom,
    };
    const visible =
      cached &&
      bounds &&
      cached.x + (bounds.x + bounds.width) * cached.zoom > 0 &&
      cached.y + (bounds.y + bounds.height) * cached.zoom > 0 &&
      cached.x + bounds.x * cached.zoom < area.current.width &&
      cached.y + bounds.y * cached.zoom < area.current.height;
    apply(
      visible
        ? cached
        : bounds
          ? fitScreenView(area.current, bounds)
          : initialView,
    );
    setReady(true);
  }, [apply, bounds, measured, projectId, stored]);

  const center = () => ({
    x: area.current.width / 2,
    y: area.current.height / 2,
  });
  const zoomTo = (level: number) =>
    applyInteraction(zoomAround(current.current, center(), level));
  const panTo = (point: Point) =>
    applyInteraction({ ...current.current, ...point });
  const reveal = useCallback(
    (target: Bounds, canvas: HTMLDivElement | null) => {
      measure(canvas);
      const next = revealScreenBounds(current.current, area.current, target);
      if (next !== current.current) apply(next, true);
    },
    [apply, measure],
  );

  useEffect(() => {
    const canvas = element.current;
    if (!projectId || !canvas) return;
    const queue = (next: Viewport) => {
      interactionRevision.current++;
      current.current = next;
      if (!frame.current)
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          apply(current.current, true);
        });
    };
    const localAnchor = (x: number, y: number) => {
      const rect = canvas.getBoundingClientRect();
      return { x: x - rect.left, y: y - rect.top };
    };
    const accepts = (event: Event) =>
      event.target instanceof Element &&
      !event.target.closest(
        "input, textarea, select, [contenteditable], [data-viewport-control]",
      );
    const wheel = (event: WheelEvent) => {
      if (!accepts(event) || !event.cancelable) return;
      const { deltaMode, deltaX, deltaY, ctrlKey, altKey, metaKey } = event;
      if (metaKey || (!deltaX && !deltaY)) return;
      event.preventDefault();
      const unit =
        deltaMode === 1 ? 16 : deltaMode === 2 ? area.current.height : 1;
      const view = current.current;
      queue(
        trackpad && !ctrlKey && !altKey
          ? { ...view, x: view.x - deltaX * unit, y: view.y - deltaY * unit }
          : zoomAround(
              view,
              localAnchor(event.clientX, event.clientY),
              view.zoom *
                Math.exp(
                  Math.max(
                    -1,
                    Math.min(1, -deltaY * unit * (ctrlKey ? 0.01 : 0.0025)),
                  ),
                ),
            ),
      );
    };
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    let lastScale = 1;
    const start = (event: Event) => {
      if (!accepts(event)) return;
      event.preventDefault();
      lastScale = 1;
    };
    const change = (event: Event) => {
      if (!accepts(event)) return;
      const { scale, clientX, clientY } = event as Gesture;
      if (!Number.isFinite(scale) || scale <= 0) return;
      event.preventDefault();
      const anchor = Number.isFinite(clientX)
        ? localAnchor(clientX, clientY)
        : { x: area.current.width / 2, y: area.current.height / 2 };
      queue(
        zoomAround(
          current.current,
          anchor,
          (current.current.zoom * scale) / lastScale,
        ),
      );
      lastScale = scale;
    };
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("gesturestart", start, { passive: false });
    canvas.addEventListener("gesturechange", change, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("gesturestart", start);
      canvas.removeEventListener("gesturechange", change);
    };
  }, [apply, element, projectId, trackpad]);

  const capture = useCallback(() => {
    const at = current.current;
    const size = area.current;
    const revision = interactionRevision.current;
    return () => {
      // 利用者が調整した視点は、遷移を表示する前の視点で上書きしない。
      if (revision !== interactionRevision.current) return;
      apply(
        {
          zoom: at.zoom,
          x: at.x + (area.current.width - size.width) / 2,
          y: at.y + (area.current.height - size.height) / 2,
        },
        true,
      );
    };
  }, [apply]);

  return {
    capture,
    view,
    current,
    area,
    ready,
    reveal,
    panTo,
    zoomTo,
    fit: (target = bounds) =>
      target && applyInteraction(fitScreenView(area.current, target)),
  };
}
