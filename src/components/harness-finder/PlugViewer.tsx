import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { plugSize } from './plugSize';
import type { createPlugRenderer } from './plugRenderer';

type Renderer = NonNullable<Awaited<ReturnType<typeof createPlugRenderer>>>;
type Model = Awaited<ReturnType<Renderer['getModel']>>;

const viewNames = { back: 'Wire side', face: 'Plug side', flat: 'Diagrams' };
export type PlugView = keyof typeof viewNames;

// Notches are compared head-on from the plug side. Wiring starts slightly turned, from the wire side.
const wirePose = { yaw: 17, pitch: 11.5 };
const notchPose = { yaw: 180, pitch: 0 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// One camera for every plug on a step, so the plugs turn together and their pins line up.
// `renderer` is undefined while Three.js loads and null when WebGL isn't available.
export function usePlugViewer(mode: 'notch' | 'wiring' = 'wiring') {
  const notch = mode === 'notch';
  const initial = notch ? notchPose : wirePose;
  const [renderer, setRenderer] = useState<Renderer | null>();
  const [pose, setPose] = useState(initial);
  const [flat, setFlat] = useState(false);
  const animation = useRef(0);
  const facing = Math.cos(pose.yaw * Math.PI / 180);
  const view: PlugView = flat ? 'flat' : facing >= 0 ? 'back' : 'face';
  // Seen from the side, a notch model shows neither end.
  const profile = notch && Math.abs(facing) < 0.3;

  useEffect(() => {
    if (!window.WebGL2RenderingContext) {
      setRenderer(null);
      return;
    }
    const controller = new AbortController();
    let active: Renderer | undefined;
    const fallback = () => {
      if (!controller.signal.aborted) setRenderer(null);
    };
    import('./plugRenderer').then(({ createPlugRenderer }) =>
      createPlugRenderer(controller.signal, fallback, notch)
    ).then(stage => {
      active = stage;
      if (controller.signal.aborted) stage?.dispose();
      else setRenderer(stage ?? null);
    }).catch(fallback);
    return () => {
      controller.abort();
      active?.dispose();
      cancelAnimationFrame(animation.current);
    };
  }, [notch]);

  function rotate(yaw: number, pitch: number) {
    cancelAnimationFrame(animation.current);
    setPose({ yaw, pitch: clamp(pitch, -55, 65) });
  }

  // Turn to a side's starting angle, or show the flat diagrams.
  function choose(next: PlugView) {
    cancelAnimationFrame(animation.current);
    setFlat(next === 'flat');
    if (next === 'flat') return;
    const target = (notch ? 0 : wirePose.yaw) + (next === 'face' ? 180 : 0);
    const delta = target - pose.yaw - 360 * Math.round((target - pose.yaw) / 360);
    if (!renderer || flat || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPose({ ...initial, yaw: target });
      return;
    }
    const start = performance.now();
    function tick(now: number) {
      const t = clamp((now - start) / 360, 0, 1);
      const ease = t * t * (3 - 2 * t);
      setPose({ yaw: pose.yaw + delta * ease, pitch: pose.pitch + (initial.pitch - pose.pitch) * ease });
      if (t < 1) animation.current = requestAnimationFrame(tick);
    }
    animation.current = requestAnimationFrame(tick);
  }

  return { renderer, pose, view, choose, rotate, notch, profile };
}

export type PlugViewer = ReturnType<typeof usePlugViewer>;

export function ViewSwitch({ viewer }: { viewer: PlugViewer }) {
  const views: PlugView[] = viewer.notch ? ['face', 'back', 'flat'] : ['back', 'face', 'flat'];
  return (
    <div className="view-switch" role="group" aria-label={viewer.notch ? 'Notch view' : 'Wiring view'}>
      {views.map(id => (
        <button key={id} type="button" aria-pressed={viewer.view === id && (id === 'flat' || !viewer.profile)}
          onClick={() => viewer.choose(id)}
          onKeyDown={event => {
            // The arrow keys turn the plugs, for people who can't drag.
            if (!viewer.renderer || viewer.view === 'flat' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            viewer.rotate(viewer.pose.yaw + (event.key === 'ArrowLeft' ? 15 : -15), viewer.pose.pitch);
          }}>
          {viewNames[id]}
        </button>
      ))}
    </div>
  );
}

// A plug that turns when dragged. `children` is the fixed picture shown when 3D isn't available.
export function PlugCanvas({ viewer, housing, pattern, alt, children }: {
  viewer: PlugViewer; housing: string; pattern?: string; alt: string; children: ReactNode;
}) {
  const { renderer, pose, rotate } = viewer;
  const [model, setModel] = useState<Model | null>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number } | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!renderer) return;
    let current = true;
    renderer.getModel(housing).then(result => {
      if (current) setModel(result);
    }).catch(() => {
      if (current) setModel(null);
    });
    return () => { current = false; };
  }, [renderer, housing]);

  // Don't leave a stalled download on “Loading”. The model still replaces the picture if it arrives.
  useEffect(() => {
    const timer = window.setTimeout(() => setModel(current => current ?? null), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    if (canvas.current && model) model.draw(canvas.current, pose.yaw, pose.pitch, pattern);
  }, [model, pose, pattern]);

  // The fixed pictures use a different camera, so they only replace a model that can't be shown.
  if (renderer === null || model === null) return children;
  if (!model || !renderer) {
    const { width, height } = plugSize(viewer.notch, housing);
    return (
      <span className="plug-viewer plug-loading" aria-busy="true">
        <span style={{ aspectRatio: width + ' / ' + height }}>Loading 3D view…</span>
      </span>
    );
  }

  function begin(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    moved.current = false;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ...pose };
  }

  function move(event: PointerEvent<HTMLSpanElement>) {
    const origin = start.current;
    if (!origin || origin.id !== event.pointerId) return;
    const dx = event.clientX - origin.x, dy = event.clientY - origin.y;
    if (!moved.current && Math.hypot(dx, dy) < 5) return;
    moved.current = true;
    const scale = 280 / event.currentTarget.clientWidth;
    rotate(origin.yaw - dx * scale, origin.pitch + dy * scale * 0.6);
  }

  return (
    <span className="plug-viewer" onPointerDown={begin} onPointerMove={move}
      onLostPointerCapture={() => { start.current = null; }}
      onClickCapture={event => {
        // A drag that ends on a card must not select it. Keyboard clicks have no detail.
        if (moved.current && event.detail) event.stopPropagation();
      }}>
      <canvas ref={canvas} width={model.width} height={model.height}
        role="img" aria-label={alt} />
    </span>
  );
}
