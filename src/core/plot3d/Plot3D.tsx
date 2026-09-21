/**
 * The 3D plotting surface.
 *
 * Mirrors `Plot2D`: takes data domains plus an array of plain layer
 * descriptors, owns the canvas and the interaction, and holds no state a
 * visualization has to manage.
 *
 * Rendering is on demand — one frame when the layers change and one per orbit
 * event — rather than a permanent animation loop, so an idle 3D panel costs
 * nothing.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { scaleLinear } from 'd3-scale';
import { palette, resolveColor } from '../color';
import { clamp } from '../math/grid';
import { formatTick } from '../plot2d/axes';
import { type Layer3D } from './layers3d';
import { makeScale, type Scene3DScale } from './scene';
import { buildSurface } from './surface';

const HALF = 1;

export interface Plot3DProps {
  xDomain: [number, number];
  yDomain: [number, number];
  /** Domain of the response, which becomes the vertical axis. */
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
  return sprite;
}

/** Box edges, tick marks and tick labels for all three axes. */
function buildBox(scale: Scene3DScale, layer: { xLabel?: string; yLabel?: string; zLabel?: string }) {
  const group = new THREE.Group();
  const h = scale.half;

  // The twelve edges of the cube.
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
      new THREE.LineBasicMaterial({ color: palette.grid, transparent: true, opacity: 0.55 }),
    ),
  );

  // Ticks from d3-scale, the same call `plot2d/axes.ts` makes, so the two
  // plotting layers label identical data identically.
  const tickPoints: number[] = [];
  const addTicks = (
    domain: [number, number],
    project: (v: number) => number,
    axis: 'x' | 'y' | 'z',
  ) => {
    const ticks = scaleLinear().domain(domain).ticks(4);
    const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
    for (const t of ticks) {
      const p = project(t);
      const inner = 0.06 * h;
      if (axis === 'x') {
        tickPoints.push(p, -h, h, p, -h, h + inner);
      } else if (axis === 'z') {
        tickPoints.push(h, -h, p, h + inner, -h, p);
      } else {
        tickPoints.push(-h, p, h, -h - inner, p, h);
      }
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
  group.add(
    new THREE.LineSegments(tickGeometry, new THREE.LineBasicMaterial({ color: palette.axis })),
  );

  if (layer.xLabel) {
    const l = makeLabel(layer.xLabel, palette.text, 0.2);
    l.position.set(0, -h - 0.3, h + 0.5);
    group.add(l);
  }
  if (layer.yLabel) {
    const l = makeLabel(layer.yLabel, palette.text, 0.2);
    l.position.set(h + 0.6, -h - 0.3, 0);
    group.add(l);
  }
  if (layer.zLabel) {
    const l = makeLabel(layer.zLabel, palette.text, 0.2);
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
      const withMap = mat as unknown as { map?: THREE.Texture };
      withMap.map?.dispose();
      mat.dispose();
    }
  });
}

export function Plot3D({
  xDomain,
  yDomain,
  zDomain,
  layers,
  height = 460,
  xLabel,
  yLabel,
  zLabel,
}: Plot3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // The canvas is created by three.js rather than by JSX. React 18's
  // StrictMode mounts effects twice in development, and the cleanup below has
  // to force the WebGL context loss to avoid leaking contexts across module
  // switches — a force-lost canvas can never host a renderer again, so the
  // second mount must get a fresh element.
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentRef = useRef<THREE.Group | null>(null);
  const frameRef = useRef<number | null>(null);

  // Layers are read inside pointer handlers that are attached once, so they go
  // through a ref rather than being captured by a stale closure.
  const layersRef = useRef(layers);
  layersRef.current = layers;

  const scaleRef = useRef<Scene3DScale>(makeScale(xDomain, yDomain, zDomain, HALF));
  scaleRef.current = makeScale(xDomain, yDomain, zDomain, HALF);

  const pickablesRef = useRef<{ mesh: THREE.Object3D; layerIndex: number }[]>([]);
  const dragRef = useRef<{
    layerIndex: number;
    pointIndex: number;
    plane: THREE.Plane;
    /**
     * The scale as it stood when the point was grabbed.
     *
     * The live scale is refitted to the data every render, so mapping the
     * pointer through it mid-drag feeds back on itself: the point rises, the
     * domain grows, every pixel becomes worth more response, and the next
     * frame moves it further still. One short drag would send the value to
     * infinity. Holding the scale fixed for the gesture breaks that loop.
     */
    scale: Scene3DScale;
    /** Range the dragged value is held within, so the view cannot be blown apart. */
    limit: [number, number];
  } | null>(null);

  const [failed, setFailed] = useState(false);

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
    // Capping the pixel ratio keeps a retina display from quadrupling the
    // fragment cost for a difference nobody can see on a chart.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(2.85, 2.22, 3.15);
    cameraRef.current = camera;

    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 6, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-4, -2, -3);
    scene.add(fill);

    const controls = new OrbitControls(camera, canvas);
    // Aimed a little below the box centre, which lifts the whole scene in the
    // frame. The tick and axis labels hang below the bottom face and would
    // otherwise be cropped by the panel edge.
    controls.target.set(0, -0.22, 0);
    // Without this the camera keeps its default orientation and only starts
    // pointing at the target once the reader touches it — so the opening view
    // would be aimed by accident rather than on purpose.
    controls.update();
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 1.8;
    controls.maxDistance = 14;
    controls.addEventListener('change', requestRender);
    controlsRef.current = controls;

    // Damping needs a frame or two after the pointer stops, so pump the loop
    // briefly on each interaction rather than running one forever.
    let settling = 0;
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
    let raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      controls.removeEventListener('change', requestRender);
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('change', onStart);
      controls.dispose();
      if (contentRef.current) disposeTree(contentRef.current);
      disposeTree(scene);
      // Without this the browser keeps the WebGL context alive, and a handful
      // of module switches will exhaust the limit and blank every plot.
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
    const ro = new ResizeObserver(([entry]) =>
      apply(entry.contentRect.width, entry.contentRect.height),
    );
    ro.observe(el);
    apply(el.clientWidth, el.clientHeight);
    return () => ro.disconnect();
  }, [height, ready, requestRender]);

  // Rebuild the scene contents whenever the layers change.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (contentRef.current) {
      scene.remove(contentRef.current);
      disposeTree(contentRef.current);
    }
    const group = new THREE.Group();
    contentRef.current = group;
    scene.add(group);

    const scale = scaleRef.current;
    const pickables: { mesh: THREE.Object3D; layerIndex: number }[] = [];

    layers.forEach((layer, layerIndex) => {
      switch (layer.kind) {
        case 'box':
          group.add(buildBox(scale, { xLabel, yLabel, zLabel, ...layer }));
          break;

        case 'scatter': {
          const n = layer.xs.length;
          if (n === 0) break;
          const radius = layer.radius ?? 0.035;
          const geometry = new THREE.SphereGeometry(radius, 14, 10);
          const material = new THREE.MeshLambertMaterial({
            color: new THREE.Color(resolveColor(layer.color, 'data')),
          });
          const mesh = new THREE.InstancedMesh(geometry, material, n);
          const dummy = new THREE.Object3D();
          for (let i = 0; i < n; i++) {
            const [sx, sy, sz] = scale.toScene(layer.xs[i], layer.ys[i], layer.zs[i]);
            dummy.position.set(sx, sy, sz);
            const s = layer.sizes?.[i] ?? 1;
            dummy.scale.setScalar(Number.isFinite(s) && s > 0 ? s : 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          }
          mesh.instanceMatrix.needsUpdate = true;
          group.add(mesh);
          if (layer.draggable && layer.onDragZ) pickables.push({ mesh, layerIndex });
          break;
        }

        case 'plane': {
          // Two triangles across the box, with the height taken from the plane
          // equation at each corner so it tilts correctly.
          const h = scale.half;
          const { a, b, c } = layer;
          const corner = (x: number, y: number): [number, number, number] => [
            scale.sceneX(x),
            scale.sceneY(a + b * x + c * y),
            scale.sceneZ(y),
          ];
          const [x0, x1] = scale.xDomain;
          const [y0, y1] = scale.yDomain;
          const p = [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)];
          const positions = new Float32Array([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]]);
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geometry.computeVertexNormals();
          const material = new THREE.MeshLambertMaterial({
            color: new THREE.Color(resolveColor(layer.color, 'fit')),
            transparent: true,
            opacity: layer.opacity ?? 0.42,
            side: THREE.DoubleSide,
            // Without this the translucent plane would hide points behind it
            // depending only on draw order.
            depthWrite: false,
            wireframe: layer.wireframe ?? false,
          });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.renderOrder = 1;
          group.add(mesh);
          void h;
          break;
        }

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
          group.add(
            new THREE.Mesh(
              geometry,
              new THREE.MeshLambertMaterial({
                vertexColors: true,
                transparent: (layer.opacity ?? 1) < 1,
                opacity: layer.opacity ?? 1,
                side: THREE.DoubleSide,
                depthWrite: !layer.seeThrough,
              }),
            ),
          );
          break;
        }

        case 'arrow': {
          const from = layer.from ?? [0, 0, 0];
          const start = new THREE.Vector3(...scale.toScene(from[0], from[1], from[2]));
          const end = new THREE.Vector3(...scale.toScene(layer.to[0], layer.to[1], layer.to[2]));
          const along = new THREE.Vector3().subVectors(end, start);
          const length = along.length();
          const color = new THREE.Color(resolveColor(layer.color, 'data'));

          if (length < 1e-6) {
            // A collapsed vector must still show, or it would simply vanish
            // with no hint that it had been squashed to nothing.
            const dot = new THREE.Mesh(
              new THREE.SphereGeometry(0.025, 12, 8),
              new THREE.MeshLambertMaterial({ color }),
            );
            dot.position.copy(start);
            group.add(dot);
            break;
          }

          const radius = layer.radius ?? 0.014;
          const head = Math.min(0.09, length * 0.32);
          const material = new THREE.MeshLambertMaterial({
            color,
            transparent: (layer.opacity ?? 1) < 1,
            opacity: layer.opacity ?? 1,
          });

          // Cylinders and cones are built along +Y, so each is turned to face
          // the arrow's direction and then moved to its midpoint.
          const direction = along.clone().normalize();
          const orient = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            direction,
          );

          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, Math.max(1e-4, length - head), 12),
            material,
          );
          shaft.quaternion.copy(orient);
          shaft.position
            .copy(start)
            .addScaledVector(direction, (length - head) / 2);
          group.add(shaft);

          const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.6, head, 16), material);
          cone.quaternion.copy(orient);
          cone.position.copy(end).addScaledVector(direction, -head / 2);
          group.add(cone);

          if (layer.label) {
            const sprite = makeLabel(layer.label, resolveColor(layer.color, 'data'), 0.16);
            // Clear of the tip, so two arrows meeting near the origin do not
            // stack their labels on top of each other.
            sprite.position.copy(end).addScaledVector(direction, 0.2);
            sprite.position.y += 0.06;
            group.add(sprite);
          }
          break;
        }

        case 'segments': {
          const points: number[] = [];
          for (const p of layer.points) {
            if (!p.every(Number.isFinite)) continue;
            points.push(...scale.toScene(p[0], p[1], p[2]));
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
          group.add(
            new THREE.LineSegments(
              geometry,
              new THREE.LineBasicMaterial({
                color: new THREE.Color(resolveColor(layer.color, 'grid')),
                transparent: true,
                opacity: layer.opacity ?? 0.8,
              }),
            ),
          );
          break;
        }

        case 'mesh': {
          const positions: number[] = [];
          for (const v3 of layer.vertices) positions.push(...scale.toScene(v3[0], v3[1], v3[2]));
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geometry.setIndex([...layer.indices]);
          geometry.computeVertexNormals();
          const color = new THREE.Color(resolveColor(layer.color, 'fit'));
          const mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshLambertMaterial({
              color,
              transparent: (layer.opacity ?? 1) < 1,
              opacity: layer.opacity ?? 1,
              side: THREE.DoubleSide,
              // Without this a translucent solid hides whatever is behind it
              // according to draw order alone.
              depthWrite: (layer.opacity ?? 1) >= 1,
            }),
          );
          mesh.renderOrder = 1;
          group.add(mesh);

          if (layer.edges) {
            group.add(
              new THREE.LineSegments(
                new THREE.EdgesGeometry(geometry, layer.edgeAngle ?? 1),
                new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }),
              ),
            );
          }
          break;
        }

        case 'sticks': {
          const points: number[] = [];
          for (let i = 0; i < layer.xs.length; i++) {
            if (!Number.isFinite(layer.z1[i]) || !Number.isFinite(layer.z2[i])) continue;
            points.push(...scale.toScene(layer.xs[i], layer.ys[i], layer.z1[i]));
            points.push(...scale.toScene(layer.xs[i], layer.ys[i], layer.z2[i]));
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
          group.add(
            new THREE.LineSegments(
              geometry,
              new THREE.LineBasicMaterial({
                color: new THREE.Color(resolveColor(layer.color, 'residual')),
                transparent: true,
                opacity: layer.opacity ?? 0.9,
              }),
            ),
          );
          break;
        }
      }
    });

    pickablesRef.current = pickables;
    requestRender();
  }, [layers, xLabel, yLabel, zLabel, requestRender]);

  // Dragging: grab a point and move it along the response axis only. Moving it
  // in x or y would be ambiguous on screen and would change the design matrix
  // rather than the response, which is not what a reader means to do.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const setPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pick = () => {
      const camera = cameraRef.current;
      if (!camera) return null;
      raycaster.setFromCamera(pointer, camera);
      for (const { mesh, layerIndex } of pickablesRef.current) {
        const hits = raycaster.intersectObject(mesh, false);
        if (hits.length && hits[0].instanceId !== undefined) {
          return { layerIndex, pointIndex: hits[0].instanceId };
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      setPointer(e);
      const hit = pick();
      if (!hit) return;
      const layer = layersRef.current[hit.layerIndex];
      if (layer?.kind !== 'scatter') return;

      const camera = cameraRef.current!;
      const scale = scaleRef.current;
      const origin = new THREE.Vector3(
        ...scale.toScene(layer.xs[hit.pointIndex], layer.ys[hit.pointIndex], layer.zs[hit.pointIndex]),
      );
      // A drag plane containing the world up axis and facing the camera, so
      // the pointer ray always meets it and vertical motion reads naturally.
      const toCamera = new THREE.Vector3().subVectors(camera.position, origin);
      const up = new THREE.Vector3(0, 1, 0);
      const normal = new THREE.Vector3().crossVectors(up, new THREE.Vector3().crossVectors(toCamera, up));
      if (normal.lengthSq() < 1e-8) normal.copy(toCamera);
      normal.normalize();

      // A quarter of the current span of slack at each end: enough to drag a
      // point clearly outside the cloud, while keeping the point pinned under
      // the cursor because the box does not resize mid-gesture.
      const [zLo, zHi] = scale.zDomain;
      const slack = (zHi - zLo) * 0.25;

      dragRef.current = {
        layerIndex: hit.layerIndex,
        pointIndex: hit.pointIndex,
        plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin),
        scale,
        limit: [zLo - slack, zHi + slack],
      };
      // The camera must stand still while a point is being moved, or the two
      // gestures fight each other.
      if (controlsRef.current) controlsRef.current.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) {
        setPointer(e);
        canvas.style.cursor = pick() ? 'grab' : 'default';
        return;
      }
      setPointer(e);
      const camera = cameraRef.current;
      if (!camera) return;
      raycaster.setFromCamera(pointer, camera);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(drag.plane, hit)) return;
      const layer = layersRef.current[drag.layerIndex];
      if (layer?.kind === 'scatter' && layer.onDragZ) {
        const z = drag.scale.fromSceneY(hit.y);
        layer.onDragZ(drag.pointIndex, clamp(z, drag.limit[0], drag.limit[1]));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragRef.current) return;
      dragRef.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Already released; nothing to undo.
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
    };
  }, [ready]);

  const resetView = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.set(2.85, 2.22, 3.15);
    controls.target.set(0, -0.22, 0);
    controls.update();
    requestRender();
  };

  return (
    <div ref={containerRef} className={`plot2d plot3d${height === 'fill' ? ' fill' : ''}`}>
      {failed ? (
        <div className="plot3d-fallback">
          This view needs WebGL, which this browser did not provide.
        </div>
      ) : (
        <button className="plot2d-reset" type="button" onClick={resetView}>
          reset view
        </button>
      )}
    </div>
  );
}
