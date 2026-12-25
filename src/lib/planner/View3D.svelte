<script>
  // The room in perspective: from above, or standing in it. It draws the same plan as Canvas.svelte;
  // what the shapes are is in solid.js. Only this file knows three.js, and it is loaded on demand.
  import { onMount } from 'svelte';
  import {
    BoxGeometry,
    Color,
    CylinderGeometry,
    DirectionalLight,
    EdgesGeometry,
    Group,
    HemisphereLight,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PerspectiveCamera,
    Raycaster,
    Scene,
    Spherical,
    Vector2,
    Vector3,
    WebGLRenderer
  } from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
  import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
  import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
  import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
  import { toItem } from './planner.svelte.js';
  import { canStand, doorLeaf, eyeHeight, lineEnd, openingHeights, parts, solidHeight, standingPlace, walk, wallBlocks } from './solid.js';
  import { formatSize } from './units.js';

  /** @typedef {import('./plan.js').Item} Item */
  /** @typedef {import('./plan.js').Opening} Opening */
  /** @type {{ planner: import('./planner.svelte.js').Planner, inside?: boolean }} */
  let { planner, inside = false } = $props();

  const WALL = 12;
  /** How close a dragged piece comes to a wall or a neighbour before it is pulled to it, in cm. */
  const REACH = 8;
  const ABOVE_ANGLE = 42;
  /** Pixels kept free for the hint at the top and the buttons at the bottom. */
  const TOP = 40;
  const BOTTOM = 76;
  const COLOURS = { background: '#edf1ee', floor: '#d8c7ac', line: '#c9b698', wall: '#f4f2ec', curb: '#b9c2bc', ceiling: '#fbfaf7', frame: '#ffffff', door: '#e9e2d3', accent: '#14684a', alert: '#c8361a' };
  const plan = $derived(planner.plan);
  const walls = /** @type {const} */ (['top', 'right', 'bottom', 'left']);

  /** @type {HTMLDivElement | undefined} */
  let host = $state();
  let failed = $state(false);
  let ready = $state(false);
  let busy = $state(false);
  /** The name of the piece under the pointer. @type {{ x: number, y: number, text: string } | null} */
  let tip = $state(null);

  const scene = new Scene();
  scene.background = new Color(COLOURS.background);
  const camera = new PerspectiveCamera(ABOVE_ANGLE, 1, 2, 20000);
  camera.rotation.order = 'YXZ';
  const sun = new DirectionalLight('#fff6e8', 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  const daylight = new HemisphereLight('#ffffff', '#cfc6b6', 2);
  scene.add(daylight, sun, sun.target);
  const shell = new Group();
  const pieces = new Group();
  const marks = new Group();
  scene.add(shell, pieces, marks);

  /** @type {WebGLRenderer | undefined} */
  let renderer;
  /** @type {OrbitControls | undefined} */
  let controls;
  let frame = 0;
  /** Nothing moves by itself, so a picture is only made when something has changed. */
  function draw() {
    if (!renderer || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      hideNearWalls();
      renderer?.render(scene, camera);
    });
  }

  // ---- Materials and shapes

  /** @type {Map<string, MeshStandardMaterial>} */
  const materials = new Map();
  /** Surfaces of the same colour share one material. @param {string} colour @param {{ alert?: boolean, glow?: boolean, clear?: number }} [more] */
  function material(colour, { alert = false, glow = false, clear = 1 } = {}) {
    const key = `${colour} ${alert} ${glow} ${clear}`;
    let found = materials.get(key);
    if (!found) {
      found = new MeshStandardMaterial({ color: colour, roughness: 0.9, ...(clear < 1 ? { transparent: true, opacity: clear, depthWrite: false } : {}) });
      if (alert) found.emissive.set(COLOURS.alert).multiplyScalar(0.55);
      else if (glow) found.emissive.set('#ffdf9e').multiplyScalar(0.35);
      materials.set(key, found);
    }
    return found;
  }
  const mixed = (/** @type {string} */ colour, /** @type {string} */ other, /** @type {number} */ share) => `#${new Color(colour).lerp(new Color(other), share).getHexString()}`;
  /** @param {import('./solid.js').Tone} tone @param {string} colour */
  function shade(tone, colour) {
    if (tone === 'soft') return mixed(colour, '#ffffff', 0.22);
    if (tone === 'deep') return mixed(colour, '#2b2118', 0.35);
    if (tone === 'dark') return '#35322f';
    if (tone === 'linen') return '#f7f5f0';
    return colour;
  }

  /** Take a shape out of the scene and free its memory. Materials are shared, and stay. @param {import('three').Object3D} object */
  function discard(object) {
    object.removeFromParent();
    object.traverse((o) => /** @type {any} */ (o).geometry?.dispose());
  }
  const empty = (/** @type {Group} */ group) => [...group.children].forEach(discard);

  /** @param {{ x: number, y: number, z: number, w: number, h: number, d: number }} b @param {import('three').Material} surface @param {boolean} [shadow] */
  function block(b, surface, shadow = false) {
    const mesh = new Mesh(new BoxGeometry(b.w, b.h, b.d), surface);
    mesh.position.set(b.x, b.y, b.z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** @param {Item} item @param {{ alert?: boolean, clear?: number }} [look] */
  function build(item, { alert, clear } = {}) {
    const group = new Group();
    for (const p of parts(item)) {
      const surface = material(shade(p.tone, item.colour), { alert, clear, glow: p.tone === 'light' });
      let geometry;
      if (p.shape === 'round') {
        geometry = new CylinderGeometry(0.5 * (p.taper ?? 1), 0.5, p.h, 40);
        geometry.scale(p.w, 1, p.d);
      } else if (p.soften) {
        geometry = new RoundedBoxGeometry(p.w, p.h, p.d, 3, Math.min(p.soften, p.w * 0.45, p.h * 0.45, p.d * 0.45));
      } else geometry = new BoxGeometry(p.w, p.h, p.d);
      const mesh = new Mesh(geometry, surface);
      mesh.position.set(p.x, p.y, p.z);
      mesh.castShadow = item.symbol !== 'rug' && !clear;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
  /** @param {Group} group @param {{ x: number, y: number, r: number }} at @param {number} [height] */
  function put(group, at, height = 0) {
    group.position.set(at.x, height, at.y);
    group.rotation.y = (-at.r * Math.PI) / 180; // the plan turns clockwise seen from above
  }

  /** Lines around something selected or wrong. @param {number} w @param {number} h @param {number} d @param {string} colour */
  function outline(w, h, d, colour) {
    const box = new BoxGeometry(w, h, d);
    const edges = new EdgesGeometry(box);
    const lines = new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(edges), lineMaterial(colour));
    box.dispose();
    edges.dispose();
    return lines;
  }
  /** @type {Map<string, LineMaterial>} */
  const lineMaterials = new Map();
  function lineMaterial(/** @type {string} */ colour) {
    const found = lineMaterials.get(colour) ?? new LineMaterial({ color: colour, linewidth: 2.5 });
    lineMaterials.set(colour, found);
    return found;
  }

  // ---- The room

  /** Each wall whole, and as the low edge that is left when it would be in the way. @type {{ whole: Group, edge: Group, out: Vector3, at: Vector3 }[]} */
  let sides = [];
  /** @type {Mesh | undefined} */
  let ceiling;
  /** @type {Mesh[]} */
  let openingShapes = [];

  /** @param {Opening} o @param {import('./plan.js').Plan['room']} room @param {Group} whole */
  function buildOpening(o, room, whole) {
    const across = o.wall === 'top' || o.wall === 'bottom';
    const { from, to } = openingHeights(room, o.type);
    const line = o.wall === 'top' || o.wall === 'left' ? -WALL / 2 : (across ? room.length : room.width) + WALL / 2;
    /** Along the wall, up, and thick. @param {number} a @param {number} b @param {number} low @param {number} high @param {number} thick */
    const bar = (a, b, low, high, thick) => ({ x: across ? (a + b) / 2 : line, y: (low + high) / 2, z: across ? line : (a + b) / 2, w: across ? b - a : thick, h: high - low, d: across ? thick : b - a });
    const [start, end] = [o.at - o.width / 2, o.at + o.width / 2];
    const lining = material(COLOURS.frame);
    const T = 4;
    whole.add(block(bar(start, start + T, from, to, WALL + 2), lining), block(bar(end - T, end, from, to, WALL + 2), lining), block(bar(start, end, to - T, to, WALL + 2), lining));
    if (o.type === 'window') {
      whole.add(block(bar(start, end, from, from + T, WALL + 8), lining));
      if (o.width > 70) whole.add(block(bar(o.at - 1.5, o.at + 1.5, from, to, 5), lining));
      whole.add(block(bar(start + T, end - T, from + T, to - T, 1), material('#bfe0ee', { clear: 0.35 })));
    } else {
      const leaf = doorLeaf(o, room);
      const door = block({ x: leaf.x, y: (to - T) / 2 + 0.5, z: leaf.z, w: o.width - 2, h: to - T - 1, d: 4 }, material(COLOURS.door), true);
      door.rotation.y = leaf.turn;
      door.userData.id = o.id;
      whole.add(door);
      openingShapes.push(door);
    }
    // Seen through, but can be pressed.
    const hole = block(bar(start, end, from, to, WALL + 4), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hole.receiveShadow = false;
    hole.userData.id = o.id;
    whole.add(hole);
    openingShapes.push(hole);
  }

  /** @param {import('./plan.js').Plan['room']} room @param {Opening[]} openings */
  function buildRoom(room, openings) {
    empty(shell);
    openingShapes = [];
    const { width, length, height } = room;
    shell.add(block({ x: width / 2, y: -3, z: length / 2, w: width + 2 * WALL, h: 6, d: length + 2 * WALL }, material(COLOURS.floor)));
    // A line at every metre, as on the plan.
    const lines = material(COLOURS.line);
    for (let x = 100; x < width; x += 100) shell.add(block({ x, y: 0.1, z: length / 2, w: 0.8, h: 0.2, d: length }, lines));
    for (let z = 100; z < length; z += 100) shell.add(block({ x: width / 2, y: 0.1, z, w: width, h: 0.2, d: 0.8 }, lines));
    ceiling = block({ x: width / 2, y: height + 3, z: length / 2, w: width + 2 * WALL, h: 6, d: length + 2 * WALL }, material(COLOURS.ceiling));
    shell.add(ceiling);

    sides = walls.map((wall) => {
      const whole = new Group();
      const edge = new Group();
      for (const b of wallBlocks(room, openings, wall, WALL)) {
        whole.add(block(b, material(COLOURS.wall)));
        const low = b.y - b.h / 2;
        if (low < 1) edge.add(block({ ...b, y: 4, h: 8 }, material(COLOURS.curb)));
      }
      for (const o of openings) if (o.wall === wall) buildOpening(o, room, whole);
      shell.add(whole, edge);
      const out = { top: new Vector3(0, 0, -1), bottom: new Vector3(0, 0, 1), left: new Vector3(-1, 0, 0), right: new Vector3(1, 0, 0) }[wall];
      const at = new Vector3(wall === 'right' ? width : 0, 0, wall === 'bottom' ? length : 0);
      return { whole, edge, out, at };
    });

    const reach = Math.hypot(width, length) / 2 + 50;
    sun.target.position.set(width / 2, 0, length / 2);
    sun.position.set(width / 2 + reach * 0.5, height + reach * 1.6, length / 2 + reach * 0.35);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: height + reach * 4 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  /** From above, the walls between the eye and the room are only shown by their foot. */
  function hideNearWalls() {
    const from = new Vector3();
    for (const side of sides) {
      side.whole.visible = inside || from.copy(camera.position).sub(side.at).dot(side.out) < 0;
      side.edge.visible = !side.whole.visible;
    }
    if (ceiling) ceiling.visible = inside;
  }

  // ---- Keeping the scene like the plan

  $effect(() => {
    if (!ready) return;
    const { room, openings } = $state.snapshot({ room: plan.room, openings: plan.openings });
    buildRoom(room, openings);
    if (inside) stayInside();
    else if (!moved) overview();
    else keepTarget();
    draw();
  });

  /** @type {Map<string, { shape: string, group: Group }>} */
  const built = new Map();
  $effect(() => {
    if (!ready) return;
    const items = $state.snapshot(plan.items);
    const problems = planner.problems;
    items.forEach((item, i) => {
      const alert = Boolean(problems[item.id]);
      const shape = JSON.stringify([item.symbol, item.w, item.d, item.h, item.notch, item.flip, item.colour, alert]);
      let known = built.get(item.id);
      if (known?.shape !== shape) {
        if (known) discard(known.group);
        known = { shape, group: build(item, { alert }) };
        known.group.userData.id = item.id;
        built.set(item.id, known);
        pieces.add(known.group);
      }
      // Rugs on top of each other must not flicker.
      put(known.group, item, item.symbol === 'rug' ? 0.2 + (i % 20) * 0.1 : 0);
    });
    const here = new Set(items.map((i) => i.id));
    for (const [id, { group }] of built) {
      if (here.has(id)) continue;
      discard(group);
      built.delete(id);
    }
    draw();
  });

  // What is selected, and a piece on its way from the catalogue.
  $effect(() => {
    if (!ready) return;
    empty(marks);
    const item = planner.item;
    const opening = planner.opening;
    if (item) {
      const h = solidHeight(item) + 1;
      const lines = outline(item.w + 2, h, item.d + 2, planner.problems[item.id] ? COLOURS.alert : COLOURS.accent);
      const group = new Group();
      lines.position.y = h / 2 + 0.3;
      group.add(lines);
      put(group, item);
      marks.add(group);
    } else if (opening) {
      const across = opening.wall === 'top' || opening.wall === 'bottom';
      const { from, to } = openingHeights(plan.room, opening.type);
      const line = opening.wall === 'top' || opening.wall === 'left' ? -WALL / 2 : (across ? plan.room.length : plan.room.width) + WALL / 2;
      const lines = outline(across ? opening.width : WALL + 4, to - from, across ? WALL + 4 : opening.width, COLOURS.accent);
      lines.position.set(across ? opening.at : line, (from + to) / 2, across ? line : opening.at);
      marks.add(lines);
    }
    const drag = planner.dragging;
    const at = drag && floorAt(drag.clientX, drag.clientY);
    if (drag?.product.width && at) {
      const ghost = toItem(drag.product);
      const group = build(ghost, { clear: 0.6 });
      put(group, { ...ghost, ...planner.settle(ghost, at, REACH) });
      marks.add(group);
    }
    draw();
  });

  $effect(() => {
    if (!ready || !controls) return;
    controls.enabled = !inside;
    tip = null;
    // Indoors the light also comes back from the floor and walls, onto the ceiling.
    daylight.groundColor.set(inside ? '#f6f1e8' : '#cfc6b6');
    daylight.intensity = inside ? 2.6 : 2.5;
    sun.intensity = inside ? 1.3 : 1.7;
    camera.fov = inside ? 68 : ABOVE_ANGLE;
    camera.updateProjectionMatrix();
    // Later changes to the room must not send people back to the start.
    if (inside) {
      camera.clearViewOffset();
      startInside();
    } else overview();
    draw();
  });

  // ---- Seeing from above

  /** Has the visitor chosen their own angle? Until then the room is kept in full view. */
  let moved = false;

  /** The whole room in view, from the front right. */
  function overview() {
    if (!controls || !host) return;
    const { width, length, height } = plan.room;
    // The room goes in the middle of what is left free.
    const [w, h] = [host.clientWidth, host.clientHeight];
    camera.setViewOffset(w, h, 0, (BOTTOM - TOP) / 2, w, h);
    const middle = new Vector3(width / 2, height * 0.2, length / 2);
    const from = new Vector3().setFromSphericalCoords(1, (43 * Math.PI) / 180, (28 * Math.PI) / 180);
    const corners = [0, height].flatMap((y) => [[-WALL, -WALL], [width + WALL, -WALL], [-WALL, length + WALL], [width + WALL, length + WALL]].map(([x, z]) => new Vector3(x, y, z)));
    let [near, far] = [10, 40 * Math.max(width, length, height)];
    for (let i = 0; i < 24; i++) {
      const distance = (near + far) / 2;
      camera.position.copy(middle).addScaledVector(from, distance);
      camera.lookAt(middle);
      camera.updateMatrixWorld();
      const fits = corners.every((c) => {
        const p = c.clone().project(camera);
        return p.z < 1 && Math.abs(p.x) < 0.92 && p.y < 1 - (2 * TOP) / h && p.y > (2 * BOTTOM) / h - 1;
      });
      if (fits) far = distance;
      else near = distance;
    }
    camera.position.copy(middle).addScaledVector(from, far);
    controls.target.copy(middle);
    controls.minDistance = 80;
    controls.maxDistance = far * 2.5;
    controls.update();
    moved = false;
  }
  /** Turning always goes around a point in the room. */
  function keepTarget() {
    if (!controls) return;
    const { width, length, height } = plan.room;
    const wanted = controls.target.clone().clamp(new Vector3(0, 0, 0), new Vector3(width, height, length));
    camera.position.add(wanted.clone().sub(controls.target));
    controls.target.copy(wanted);
  }
  /** @param {number} sideways @param {number} up  in degrees */
  function turnView(sideways, up) {
    if (!controls) return;
    const away = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    away.theta += (sideways * Math.PI) / 180;
    away.phi = Math.min(Math.max(away.phi - (up * Math.PI) / 180, 0.05), controls.maxPolarAngle);
    camera.position.setFromSpherical(away).add(controls.target);
    controls.update();
    moved = true;
    draw();
  }

  // ---- Standing in the room

  /** Where the visitor stands on the plan, and looks, in radians. */
  const eye = { x: 0, y: 0, turn: 0, tilt: 0 };
  let step = 0;
  function lookOut() {
    camera.position.set(eye.x, eyeHeight(plan.room), eye.y);
    camera.rotation.set(eye.tilt, eye.turn, 0);
    draw();
  }
  function startInside() {
    cancelAnimationFrame(step);
    const { room, openings, items } = $state.snapshot(plan);
    const place = standingPlace(room, openings, items);
    Object.assign(eye, { x: place.x, y: place.y, turn: Math.atan2(place.x - place.look.x, place.y - place.look.y), tilt: -0.16 });
    lookOut();
  }
  /** The room may have become smaller, or a wardrobe may stand here now. */
  function stayInside() {
    if (canStand(eye, plan.room, plan.items)) lookOut();
    else startInside();
  }
  /** @param {{ x: number, y: number }} to @param {boolean} [atOnce] */
  function walkTo(to, atOnce = false) {
    cancelAnimationFrame(step);
    const from = { x: eye.x, y: eye.y };
    const end = walk(from, to, plan.room, plan.items);
    const time = atOnce || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.min(700, 200 + Math.hypot(end.x - from.x, end.y - from.y) * 1.5);
    const began = performance.now();
    const go = (/** @type {number} */ now) => {
      const share = time ? Math.min(1, Math.max(0, (now - began) / time)) : 1;
      const eased = share * share * (3 - 2 * share);
      eye.x = from.x + (end.x - from.x) * eased;
      eye.y = from.y + (end.y - from.y) * eased;
      lookOut();
      if (share < 1) step = requestAnimationFrame(go);
    };
    go(began);
  }
  /** @param {number} ahead @param {number} aside  in cm */
  const stride = (ahead, aside) => walkTo({ x: eye.x - Math.sin(eye.turn) * ahead + Math.cos(eye.turn) * aside, y: eye.y - Math.cos(eye.turn) * ahead - Math.sin(eye.turn) * aside }, true);

  // ---- The same controls as the plan has

  /** @param {number} factor */
  export function zoom(factor) {
    if (inside) {
      camera.fov = Math.min(Math.max(camera.fov / factor, 30), 90);
      camera.updateProjectionMatrix();
    } else if (controls) {
      const away = camera.position.clone().sub(controls.target);
      away.setLength(Math.min(Math.max(away.length() / factor, controls.minDistance), controls.maxDistance));
      camera.position.copy(controls.target).add(away);
      controls.update();
      moved = true;
    }
    draw();
  }
  export function fit() {
    if (inside) {
      camera.fov = 68;
      camera.updateProjectionMatrix();
      startInside();
    } else overview();
    draw();
  }
  /** Where the piece dragged from the catalogue would land, or null when it is not over the room. */
  export const dropPoint = () => {
    const drag = planner.dragging;
    const at = drag && floorAt(drag.clientX, drag.clientY);
    if (!at) return null;
    // Without a size it cannot settle yet, but where it is let go is known.
    return drag.product.width ? planner.settle(toItem(drag.product), at, REACH) : at;
  };

  // ---- Pointers and keys

  const ray = new Raycaster();
  /** False when the point is not over the picture. @param {number} clientX @param {number} clientY */
  function aim(clientX, clientY) {
    if (!host) return false;
    const box = host.getBoundingClientRect();
    if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) return false;
    camera.updateMatrixWorld();
    ray.setFromCamera(new Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    return true;
  }
  /** @param {number} clientX @param {number} clientY @param {number} [height] */
  const floorAt = (clientX, clientY, height) => (aim(clientX, clientY) ? lineEnd(ray.ray.origin, ray.ray.direction, plan.room, height) : null);

  /** What is pressed: the nearest piece, door or window that can be seen. @param {PointerEvent} e @returns {{ id: string, piece: boolean, height: number } | null} */
  function pick(e) {
    if (!aim(e.clientX, e.clientY)) return null;
    hideNearWalls();
    // Hidden walls take their doors and windows with them. Whole walls hide what is behind them.
    const seen = [...pieces.children, ...sides.filter((s) => s.whole.visible).map((s) => s.whole)];
    const hit = ray.intersectObjects(seen, true)[0];
    if (!hit) return null;
    if (openingShapes.includes(/** @type {Mesh} */ (hit.object))) return { id: hit.object.userData.id, piece: false, height: 0 };
    const id = hit.object.parent?.userData.id;
    return id ? { id, piece: true, height: hit.point.y } : null;
  }

  /** @type {{ x: number, y: number, far: boolean, hit: ReturnType<typeof pick>, turn: number, tilt: number, drag: { id: string, height: number, dx: number, dy: number } | null } | null} */
  let press = null;

  /** @param {PointerEvent} e */
  function down(e) {
    tip = null;
    if (e.button !== 0 || !e.isPrimary) {
      // A second finger turns or zooms the view instead.
      if (press && !press.drag) press.far = true;
      return;
    }
    const hit = pick(e);
    press = { x: e.clientX, y: e.clientY, far: false, hit, turn: eye.turn, tilt: eye.tilt, drag: null };
    if (inside) return host?.setPointerCapture(e.pointerId);
    const item = hit?.piece && plan.items.find((i) => i.id === hit.id);
    if (!item || !hit) return;
    // The piece is dragged, so the view must not turn.
    e.stopPropagation();
    host?.setPointerCapture(e.pointerId);
    host?.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }));
    const at = floorAt(e.clientX, e.clientY, hit.height);
    planner.selectedId = item.id;
    planner.beginDrag();
    if (at) press.drag = { id: item.id, height: hit.height, dx: item.x - at.x, dy: item.y - at.y };
  }

  /** @param {PointerEvent} e */
  function move(e) {
    if (!press) {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const hit = pick(e);
      const item = hit?.piece && plan.items.find((i) => i.id === hit.id);
      const box = /** @type {HTMLElement} */ (host).getBoundingClientRect();
      tip = item ? { x: e.clientX - box.left, y: e.clientY - box.top, text: item.name } : null;
      return;
    }
    if (!e.isPrimary) return;
    if (!press.far && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return;
    press.far = true;
    if (press.drag) {
      e.stopPropagation();
      busy = true;
      const { id, height, dx, dy } = press.drag;
      const item = plan.items.find((i) => i.id === id);
      const at = floorAt(e.clientX, e.clientY, height);
      if (item && at) Object.assign(item, planner.settle(item, { x: at.x + dx, y: at.y + dy }, e.altKey ? 0 : REACH));
    } else if (inside) {
      busy = true;
      const each = (camera.fov * Math.PI) / 180 / (host?.clientHeight || 1);
      eye.turn = press.turn + (e.clientX - press.x) * each;
      eye.tilt = Math.min(Math.max(press.tilt + (e.clientY - press.y) * each, -1.3), 1.3);
      lookOut();
    }
  }

  /** @param {PointerEvent} e */
  function up(e) {
    if (!press || !e.isPrimary) return;
    const { far, hit, drag } = press;
    press = null;
    busy = false;
    if (drag || (hit?.piece && !inside)) planner.endDrag();
    if (far || drag || e.type === 'pointercancel') return;
    if (hit) planner.selectedId = hit.id;
    else if (inside) {
      const to = floorAt(e.clientX, e.clientY);
      // Right up against a wall there is nothing to see.
      const off = (/** @type {number} */ at, /** @type {number} */ size) => Math.min(Math.max(at, Math.min(70, size / 2)), Math.max(size - 70, size / 2));
      if (to) walkTo({ x: off(to.x, plan.room.width), y: off(to.y, plan.room.length) });
      planner.selectedId = null;
    } else planner.selectedId = null;
  }

  /** @param {KeyboardEvent} e */
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], a: [-1, 0], d: [1, 0] }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!way) return;
    const [x, y] = way;
    const arrow = e.key.startsWith('Arrow');
    if (inside) {
      if (x && arrow) {
        eye.turn -= x * 0.12;
        lookOut();
      } else stride(-y * 20, x * 20);
    } else if (!arrow) return;
    else if (planner.item) {
      // Along the walls, in the direction that comes closest to the arrow as it is seen.
      const quarter = Math.round(Math.atan2(camera.position.x - (controls?.target.x ?? 0), camera.position.z - (controls?.target.z ?? 0)) / (Math.PI / 2));
      const by = e.shiftKey ? 10 : 1;
      const [cos, sin] = [Math.round(Math.cos((quarter * Math.PI) / 2)), Math.round(Math.sin((quarter * Math.PI) / 2))];
      const { id, x: px, y: py } = planner.item;
      planner.updateItem(id, { x: px + (x * cos + y * sin) * by, y: py + (y * cos - x * sin) * by }, `nudge-${id}`);
    } else turnView(-x * 8, -y * 6);
    e.preventDefault();
  }

  /** @param {WheelEvent} e */
  function wheel(e) {
    if (!inside) return; // OrbitControls zooms from above
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.001)));
  }

  onMount(() => {
    const element = /** @type {HTMLDivElement} */ (host);
    try {
      renderer = new WebGLRenderer({ antialias: true });
    } catch {
      failed = true;
      return;
    }
    renderer.shadowMap.enabled = true;
    const picture = renderer.domElement;
    picture.setAttribute('aria-hidden', 'true');
    element.append(picture);
    controls = new OrbitControls(camera, picture);
    controls.enableDamping = false;
    controls.maxPolarAngle = (86 * Math.PI) / 180;
    controls.screenSpacePanning = false;
    controls.addEventListener('start', () => (moved = busy = true));
    controls.addEventListener('end', () => (busy = false));
    controls.addEventListener('change', () => {
      keepTarget();
      draw();
    });
    // These run before the ones of OrbitControls, which are on the picture itself.
    element.addEventListener('pointerdown', down, true);
    element.addEventListener('pointermove', move, true);
    element.addEventListener('wheel', wheel, { passive: false });
    picture.addEventListener('webglcontextrestored', draw);

    const size = new ResizeObserver(() => {
      const [w, h] = [element.clientWidth, element.clientHeight];
      if (!w || !h) return;
      renderer?.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer?.setSize(w, h);
      camera.aspect = w / h;
      if (camera.view?.enabled) camera.setViewOffset(w, h, 0, (BOTTOM - TOP) / 2, w, h);
      camera.updateProjectionMatrix();
      if (!ready) ready = true;
      else if (!inside && !moved) overview();
      draw();
    });
    size.observe(element);

    return () => {
      size.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(step);
      controls?.dispose();
      for (const group of [shell, pieces, marks]) empty(group);
      for (const m of [...materials.values(), ...lineMaterials.values()]) m.dispose();
      sun.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      picture.remove();
      renderer = undefined;
    };
  });
</script>

{#if failed}
  <div class="failed" role="alert">
    <p>This browser cannot show the room in 3D. It may be turned off in its settings, or not supported by this device. The plan works as before.</p>
  </div>
{:else}
  <!-- Everything here can also be done without a pointer: the keys below, and the list and buttons in the side panel. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={host}
    class={['room', inside && 'inside', busy && 'busy', tip && !inside && 'over']}
    role="application"
    tabindex="0"
    aria-label="{plan.name} in 3D, {formatSize([plan.room.width, plan.room.length], plan.unit)}, {inside ? 'standing in the room' : 'from above'}"
    aria-describedby="how-3d"
    onpointerup={up}
    onpointercancel={up}
    onpointerleave={() => (tip = null)}
    onkeydown={key}
  >
    {#if tip}<span class="tip" style:left="{tip.x}px" style:top="{tip.y}px">{tip.text}</span>{/if}
  </div>
  <p id="how-3d" class="how">
    {inside ? 'Drag to look around. Press the floor to walk there, or use the arrow keys.' : 'Drag the floor to turn the room. Drag furniture to move it.'}
  </p>
{/if}

<style>
  .room {
    position: absolute;
    inset: 0;
    overflow: hidden;
    outline: none;
    cursor: grab;
    user-select: none;
    touch-action: none;
  }
  .room.over {
    cursor: move;
  }
  .room.busy {
    cursor: grabbing;
  }
  .room :global(canvas) {
    display: block;
  }
  .room:focus-visible::after {
    content: '';
    position: absolute;
    inset: 0;
    border: 3px solid var(--accent);
    pointer-events: none;
  }
  .tip {
    position: absolute;
    z-index: 1;
    padding: 0.125rem 0.375rem;
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
    color: #fff;
    background: var(--ink);
    border-radius: var(--radius);
    translate: 0.75rem 0.75rem;
    pointer-events: none;
  }
  .how {
    position: absolute;
    inset-block-start: 0.75rem;
    inset-inline-start: 1rem;
    max-inline-size: calc(100% - 2rem);
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.35;
    color: var(--muted);
    pointer-events: none;
  }
  .room.inside + .how {
    padding: 0.375rem 0.625rem;
    color: var(--ink);
    background: rgb(255 255 255 / 0.88);
    border-radius: var(--radius);
  }
  .failed {
    display: grid;
    place-content: center;
    block-size: 100%;
    padding: 4rem 2rem;
    max-inline-size: 34rem;
    margin-inline: auto;
  }
</style>
