/**
 * The 3D plotting surface.
 *
 * Mirrors `Plot2D`: takes data domains plus an array of plain layer
 * descriptors, owns the canvas and the camera, and holds no state a
 * visualization has to manage. The reader orbits with the mouse (drag to turn,
 * wheel to zoom, right-drag to pan) and "reset view" puts the camera back.
 *
 * Nothing in the scene is dragged. Moving a point through a 3D picture is
 * ambiguous on a flat screen, so modules drive the scene from a slider or a 2D
 * plot instead, and the domains are fixed by the caller rather than refitted
 * to the data — the refit is what once made a dragged point run away.
 *
 * Rendering is on demand — one frame when the layers change and a few per
 * orbit gesture — rather than a permanent animation loop, so an idle panel
 * costs nothing.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { scaleLinear } from 'd3-scale';
import { palette, resolveColor } from '../color';
import { formatTick } from '../plot2d/axes';
import type { Layer3D } from './layers3d';
import { makeScale, type Scene3DScale } from './scene';
import { buildSurface } from './surface';

const HALF = 1;
const CAMERA_HOME = new THREE.Vector3(2.7, 2.0, 3.0);
/**
 * Aimed a little below the box centre, which lifts the scene in the frame: the
 * tick labels hang under the bottom face and would otherwise be cropped.
 */
const TARGET_HOME = new THREE.Vector3(0, -0.2, 0);

export interface Plot3DProps {
  xDomain: [number, number];
  yDomain: [number, number];
  /** Domain of the height, the vertical axis. Fixed by the caller. */
  zDomain: [number, number];
  layers: Layer3D[];
  /** Pixel height, or `'fill'` to take the height the layout gives it. */
  height?: number | 'fill';
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
}

/** A text sprite, the cheapest way to get a label into a three.js scene. */
function makeLabel(text: string, color: string, scale = 0.16): THREE.Sprite {
  const pad = 8;
  const font = '32px ui-monospace, SFMono-Regular, Menlo, monospace';
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const width = Math.ceil(measure.measureText(text).width) + pad * 2;
  const height = 48;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pad, height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
  );
  sprite.scale.set((width / height) * scale, scale, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Box edges, tick marks and tick labels for all three axes. */
function buildBox(scale: Scene3DScale, labels: { xLabel?: string; yLabel?: string; zLabel?: string }) {
  const group = new THREE.Group();
  const h = scale.half;

  const corners: [number, number, number][] = [];
  for (const sx of [-h, h]) for (const sy of [-h, h]) for (const sz of [-h, h]) corners.push([sx, sy, sz]);
  const edgePoints: number[] = [];
  for (let i = 0; i < corners.length; i++) {
    for (let j = i + 1; j < corners.length; j++) {
      const shared = corners[i].filter((v, k) => v === corners[j][k]).length;
      if (shared === 2) edgePoints.push(...corners[i], ...corners[j]);
    }
  }
  const edgeGeometry = new THREE.BufferGeometry();
  edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(edgePoints, 3));
  group.add(
    new THREE.LineSegments(
      edgeGeometry,
      new THREE.LineBasicMaterial({ color: palette.axis, transparent: true, opacity: 0.55 }),
    ),
  );

  // Ticks from d3-scale, the same call `plot2d/axes.ts` makes, so the two
  // plotting layers label identical data identically.
  const tickPoints: number[] = [];
  const addTicks = (domain: [number, number], project: (v: number) => number, axis: 'x' | 'y' | 'z') => {
    const ticks = scaleLinear().domain(domain).ticks(4);
    const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
    const inner = 0.06 * h;
    for (const t of ticks) {
      const p = project(t);
      if (axis === 'x') tickPoints.push(p, -h, h, p, -h, h + inner);
      else if (axis === 'z') tickPoints.push(h, -h, p, h + inner, -h, p);
      else tickPoints.push(-h, p, h, -h - inner, p, h);
      const label = makeLabel(formatTick(t, step), palette.muted, 0.12);
      // Each axis pushes its labels outward along the two directions it is not
      // running in, so the three sets cannot collide near the front corner.
      if (axis === 'x') label.position.set(p, -h - 0.11, h + 0.26);
      else if (axis === 'z') label.position.set(h + 0.3, -h - 0.11, p);
      else label.position.set(-h - 0.36, p, h + 0.06);
      group.add(label);
    }
  };
  addTicks(scale.xDomain, scale.sceneX, 'x');
  addTicks(scale.yDomain, scale.sceneZ, 'z');
  addTicks(scale.zDomain, scale.sceneY, 'y');

  const tickGeometry = new THREE.BufferGeometry();
  tickGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tickPoints, 3));
  group.add(new THREE.LineSegments(tickGeometry, new THREE.LineBasicMaterial({ color: palette.axis })));

  if (labels.xLabel) {
    const l = makeLabel(labels.xLabel, palette.text, 0.2);
    l.position.set(0, -h - 0.3, h + 0.5);
    group.add(l);
  }
  if (labels.yLabel) {
    const l = makeLabel(labels.yLabel, palette.text, 0.2);
    l.position.set(h + 0.6, -h - 0.3, 0);
    group.add(l);
  }
  if (labels.zLabel) {
    const l = makeLabel(labels.zLabel, palette.text, 0.2);
    l.position.set(-h - 0.62, h * 0.95, h + 0.06);
    group.add(l);
  }
  return group;
}

/** Free every geometry, material and texture an object owns, recursively. */
function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const any = obj as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    any.geometry?.dispose();
    const m = any.material;
    for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
      (mat as unknown as { map?: THREE.Texture }).map?.dispose();
      mat.dispose();
    }
  });
}

/** Material for a solid mark. Translucent ones stay out of the depth buffer so they never hide what is behind them. */
function solid(color: string, opacity = 1) {
  return new THREE.MeshLambertMaterial({
    color: new THREE.Color(color),
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
    side: THREE.DoubleSide,
  });
}

/** Build the three.js objects for one layer. */
function buildLayer(layer: Layer3D, scale: Scene3DScale, labels: Parameters<typeof buildBox>[1]): THREE.Object3D | null {
  const at = (p: readonly [number, number, number]) => new THREE.Vector3(...scale.toScene(p[0], p[1], p[2]));

  switch (layer.kind) {
    case 'box':
      return buildBox(scale, labels);

    case 'surface': {
      const mesh = buildSurface(
        layer.xs.map(scale.sceneX),
        layer.ys.map(scale.sceneZ),
        layer.z.map((row) => row.map(scale.sceneY)),
        [-scale.half, scale.half],
      );
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(mesh.colors, 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      geometry.computeVertexNormals();
      const opacity = layer.opacity ?? 1;
      return new THREE.Mesh(
        geometry,
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          transparent: opacity < 1,
          opacity,
          side: THREE.DoubleSide,
          // A translucent surface is drawn before the marks on it and writes
          // depth, so it still hides what is underneath it from above while
          // letting the walker and trail on top show cleanly.
          depthWrite: true,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
    }

    case 'spheres': {
      const group = new THREE.Group();
      const geometry = new THREE.SphereGeometry(layer.radius ?? 0.04, 18, 12);
      const material = solid(resolveColor(layer.color, 'highlight'));
      for (const p of layer.points) {
        if (!p.every(Number.isFinite)) continue;
        const m = new THREE.Mesh(geometry, material);
        m.position.copy(at(p));
        group.add(m);
      }
      return group;
    }

    case 'tube': {
      const pts = layer.points.filter((p) => p.every(Number.isFinite)).map(at);
      if (pts.length < 2) return null;
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
      const geometry = new THREE.TubeGeometry(path, pts.length - 1, layer.radius ?? 0.012, 8, false);
      const mesh = new THREE.Mesh(geometry, solid(resolveColor(layer.color, 'data'), layer.opacity ?? 1));
      mesh.renderOrder = 2;
      return mesh;
    }

    case 'arrow': {
      const start = at(layer.from);
      const end = at(layer.to);
      const along = new THREE.Vector3().subVectors(end, start);
      const length = along.length();
      const color = resolveColor(layer.color, 'data');
      const material = solid(color, layer.opacity ?? 1);
      const group = new THREE.Group();
      if (length < 1e-6) {
        // A collapsed vector must still show, or it would vanish with no hint
        // that it had shrunk to nothing.
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), material);
        dot.position.copy(start);
        group.add(dot);
        return group;
      }
      const radius = layer.radius ?? 0.012;
      const head = Math.min(0.08, length * 0.35);
      const direction = along.clone().normalize();
      const orient = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, Math.max(1e-4, length - head), 12),
        material,
      );
      shaft.quaternion.copy(orient);
      shaft.position.copy(start).addScaledVector(direction, (length - head) / 2);
      group.add(shaft);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.8, head, 16), material);
      cone.quaternion.copy(orient);
      cone.position.copy(end).addScaledVector(direction, -head / 2);
      group.add(cone);

      if (layer.label) {
        const sprite = makeLabel(layer.label, color, 0.14);
        sprite.position.copy(end).addScaledVector(direction, 0.12);
        sprite.position.y += 0.05;
        group.add(sprite);
      }
      group.renderOrder = 3;
      return group;
    }

    case 'segments': {
      const points: number[] = [];
      for (const [p, q] of layer.pairs) {
        if (!p.every(Number.isFinite) || !q.every(Number.isFinite)) continue;
        points.push(...scale.toScene(p[0], p[1], p[2]), ...scale.toScene(q[0], q[1], q[2]));
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      return new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({
          color: new THREE.Color(resolveColor(layer.color, 'grid')),
          transparent: true,
          opacity: layer.opacity ?? 0.8,
        }),
      );
    }

    case 'mesh': {
      const positions: number[] = [];
      for (const p of layer.vertices) positions.push(...scale.toScene(p[0], p[1], p[2]));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex([...layer.indices]);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, solid(resolveColor(layer.color, 'fit'), layer.opacity ?? 1));
      mesh.renderOrder = 1;
      return mesh;
    }
  }
}

export function Plot3D({ xDomain, yDomain, zDomain, layers, height = 460, xLabel, yLabel, zLabel }: Plot3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // The canvas is created by three.js rather than by JSX. React 18's
  // StrictMode mounts effects twice in development, and the cleanup has to
  // force the WebGL context loss so module switches do not leak contexts — a
  // force-lost canvas can never host a renderer again, so each mount must get
  // a fresh element.
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentRef = useRef<THREE.Group | null>(null);
  const frameRef = useRef<number | null>(null);

  const requestRender = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (renderer && scene && camera) renderer.render(scene, camera);
    });
  }, []);

  // One-time setup of the renderer, camera and controls.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      // A machine without WebGL should get a message, not a blank rectangle.
      setFailed(true);
      return;
    }
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.insertBefore(canvas, container.firstChild);
    canvasRef.current = canvas;
    setFailed(false);
    setReady(true);
    renderer.setClearColor(new THREE.Color(palette.panel), 1);
    // A retina display would otherwise quadruple the fragment cost for a
    // difference nobody can see on a chart.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.copy(CAMERA_HOME);
    cameraRef.current = camera;

    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 6, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-4, -2, -3);
    scene.add(fill);

    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(TARGET_HOME);
    // Without this the camera keeps its default orientation until the reader
    // first touches it, so the opening view would be aimed by accident.
    controls.update();
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 1.8;
    controls.maxDistance = 12;
    controls.addEventListener('change', requestRender);
    controlsRef.current = controls;

    // Damping needs frames after the pointer stops, so pump the loop briefly
    // on each interaction rather than running one forever.
    let settling = 0;
    let raf = 0;
    const tick = () => {
      if (settling > 0) {
        settling--;
        controls.update();
        requestRender();
      }
      raf = requestAnimationFrame(tick);
    };
    const onStart = () => {
      settling = 90;
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('change', onStart);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      controls.removeEventListener('change', requestRender);
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('change', onStart);
      controls.dispose();
      disposeTree(scene);
      // Without this the browser keeps the WebGL context alive, and a handful
      // of module switches exhausts the limit and blanks every plot.
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      canvasRef.current = null;
      setReady(false);
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      contentRef.current = null;
    };
  }, [requestRender]);

  // Size tracking.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || !ready) return;
    const fill = height === 'fill';
    const apply = (w: number, boxHeight: number) => {
      const renderer = rendererRef.current;
      const camera = cameraRef.current;
      const canvas = canvasRef.current;
      if (!renderer || !camera || !canvas || w <= 0) return;
      // A filling plot takes its height from the box CSS gives it; a fixed one
      // sets that height itself, so reading it back would be circular.
      const h = fill ? boxHeight : (height as number);
      if (h <= 0) return;
      renderer.setSize(w, h, false);
      canvas.style.height = fill ? '100%' : `${h}px`;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      requestRender();
    };
    const ro = new ResizeObserver(([entry]) => apply(entry.contentRect.width, entry.contentRect.height));
    ro.observe(el);
    apply(el.clientWidth, el.clientHeight);
    return () => ro.disconnect();
  }, [height, ready, requestRender]);

  // Rebuild the scene contents whenever the layers or domains change.
  const domainKey = `${xDomain}|${yDomain}|${zDomain}`;
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !ready) return;
    if (contentRef.current) {
      scene.remove(contentRef.current);
      disposeTree(contentRef.current);
    }
    const group = new THREE.Group();
    contentRef.current = group;
    scene.add(group);
    const scale = makeScale(xDomain, yDomain, zDomain, HALF);
    for (const layer of layers) {
      const obj = buildLayer(layer, scale, { xLabel, yLabel, zLabel });
      if (obj) group.add(obj);
    }
    requestRender();
    // The domains are compared by value through domainKey, so a caller passing
    // fresh arrays each render does not rebuild the scene for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers, domainKey, xLabel, yLabel, zLabel, ready, requestRender]);

  const resetView = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.copy(CAMERA_HOME);
    controls.target.copy(TARGET_HOME);
    controls.update();
    requestRender();
  };

  return (
    <div ref={containerRef} className={`plot2d plot3d${height === 'fill' ? ' fill' : ''}`}>
      {failed ? (
        <div className="plot3d-fallback">This view needs WebGL, which this browser did not provide.</div>
      ) : (
        <button className="plot2d-reset" type="button" onClick={resetView}>
          reset view
        </button>
      )}
    </div>
  );
}
