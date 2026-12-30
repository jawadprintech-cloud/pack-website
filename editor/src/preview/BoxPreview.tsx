import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import type { ResolvedCatalog } from "../../shared/catalog";
import { surfaceView, type Design, type Side } from "../../shared/design";
import { mirrorDieline, type Dieline, type DielineFitting, type DielinePanel } from "../../shared/dieline";
import { triangulatePanel } from "./mesh";
import { deformPoint, flat3, foldFromOpenAmount, foldedBounds, meshMatrix, panelTransforms, type FoldState } from "../../shared/fold";
import { applyDir, applyPoint, type Vec3 } from "../../shared/mat4";
import type { Pt } from "../../shared/geom";
import { finishById, renderDesign, type RenderSources } from "../render/renderDesign";
import { BACKDROPS, backdropCanvas, backdropUrl, drawCover, loadPhotos, MAX_BACKDROP_PHOTOS, photoToDataUrl, savePhotos } from "./backgrounds";

const BG_KEY = "bb-3d-bg";

export type ViewName = "front" | "back" | "left" | "right" | "top" | "bottom" | "hero" | "heroBack" | "flat";

export interface BoxPreviewHandle {
  /** Render still images of the closed box from the given views. */
  capture(views: ViewName[], width: number, height: number): string[];
}

interface Props {
  dieline: Dieline;
  design: Design;
  catalog: ResolvedCatalog;
  sources: RenderSources;
  /** Bumped when images/fonts finish loading. */
  version: number;
  onPickPanel?: (panelId: string) => void;
  /** Face being edited; switching to the interior opens the lid so the inside is visible. */
  side?: Side;
}

const VIEW_DIRS: Record<ViewName, Vec3> = {
  front: [0, 0.12, 1],
  back: [0, 0.12, -1],
  left: [-1, 0.12, 0],
  right: [1, 0.12, 0],
  top: [0, 1, 0.02],
  bottom: [0, -1, 0.02],
  hero: [0.85, 0.65, 1.25],
  heroBack: [-0.9, 0.55, -1.2],
  flat: [0, 1, 0.02],
};

const TEX_MAX = 2048;
const X_AXIS = new THREE.Vector3(1, 0, 0);

type IblUniforms = Record<"uIblDiffuse" | "uIblSpecular" | "uIblCoat" | "uTone", { value: number }>;

const iblUniforms = (diffuse: number, specular: number, coat: number): IblUniforms => ({
  uIblDiffuse: { value: diffuse },
  uIblSpecular: { value: specular },
  uIblCoat: { value: coat },
  uTone: { value: 0 },
});

/**
 * Scale diffuse and specular image-based lighting independently, and tone the printed colour
 * (uTone > 0 deepens it like a gloss film, < 0 softens it like a matte film). The uniforms are
 * shared objects, so changing their values later re-styles the material without a recompile.
 */
function iblPatch(u: IblUniforms) {
  return (shader: { uniforms: Record<string, { value: unknown }>; fragmentShader: string }) => {
    Object.assign(shader.uniforms, u);
    shader.fragmentShader =
      "uniform float uIblDiffuse;\nuniform float uIblSpecular;\nuniform float uIblCoat;\nuniform float uTone;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
        if (uTone > 0.0) diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.0 + uTone));
        else if (uTone < 0.0) {
          float luma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(luma), -uTone) * (1.0 + 0.25 * uTone) - 0.25 * uTone;
        }`,
        )
        .replace(
          "#include <lights_fragment_maps>",
          `#include <lights_fragment_maps>
        iblIrradiance *= uIblDiffuse;
        // Metallic areas (foil) reflect much more strongly than print, as real foil does.
        #ifdef USE_METALNESSMAP
          radiance *= mix(uIblSpecular, uIblSpecular * 2.2, metalnessFactor);
        #else
          radiance *= uIblSpecular;
        #endif
        #ifdef USE_CLEARCOAT
          clearcoatRadiance *= uIblCoat;
        #endif`,
        );
  };
}

/** How each lamination shows in 3D (roughness itself comes from the finish texture). */
const LAM_LOOK: Record<string, { spec: number; coat: number; tone: number; softbox: number }> = {
  none: { spec: 1.6, coat: 0.85, tone: 0, softbox: 0 },
  matte: { spec: 0.9, coat: 0, tone: -0.08, softbox: 0 },
  "soft-touch": { spec: 0.7, coat: 0, tone: -0.12, softbox: 0 },
  gloss: { spec: 0.9, coat: 0.3, tone: 0.12, softbox: 4 },
};

/** Keep the gloss softbox high on the far side of the box, mirrored from the camera over the lid. */
function placeSoftbox(e: { camera: THREE.PerspectiveCamera; softbox: THREE.RectAreaLight; radius: number }) {
  if (!e.softbox.intensity) return;
  const c = e.camera.position;
  const flat = Math.hypot(c.x, c.z) || 1;
  const d = c.length();
  e.softbox.position.set((-c.x / flat) * d * 0.7, Math.max(c.y, d * 0.35) * 0.9, (-c.z / flat) * d * 0.7);
  e.softbox.width = e.radius * 1.6;
  e.softbox.height = e.radius * 0.22;
  e.softbox.lookAt(0, 0, 0);
}

/** Framing factors on the bounding sphere: the closed box fills most of the view, the flat sheet a little less. */
const FIT_BOX = 1.0;
const FIT_SHEET = 0.95;

/** Camera distance that fits a sphere of `radius` in both the vertical and horizontal field of view. */
function fitDistance(radius: number, cam: THREE.PerspectiveCamera, aspect = cam.aspect): number {
  const v = (cam.fov * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return radius / Math.sin(Math.min(v, h) / 2);
}

interface PanelMesh {
  panel: DielinePanel;
  geo: THREE.BufferGeometry;
  base: Float32Array; // flat 3D positions
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  /** Crisp outline along the panel edge so light boards stay readable. */
  edge: THREE.LineLoop;
  edgeBase: Float32Array;
  /** Spouts / valves mounted on this panel. */
  fits: { f: DielineFitting; obj: THREE.Group }[];
}

const fittingMat = new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.45, metalness: 0.05 });

/** A screw-cap spout or a degassing valve, built along +Y (spout axis / valve normal) at the origin. */
function fittingObject(f: DielineFitting): THREE.Group {
  const g = new THREE.Group();
  const r = f.size / 2;
  const add = (geo: THREE.BufferGeometry, y: number) => {
    const m = new THREE.Mesh(geo, fittingMat);
    m.position.y = y;
    m.castShadow = true;
    g.add(m);
  };
  if (f.type === "spout") {
    // Weld boat (flattened into the seal), neck with a flange, then a ribbed cap.
    const boat = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r * 0.75, r * 1.1, 24), fittingMat);
    boat.scale.set(1, 1, 0.35);
    boat.position.y = -r * 0.3;
    g.add(boat);
    add(new THREE.CylinderGeometry(r * 0.62, r * 0.62, r * 0.9, 24), r * 0.65);
    add(new THREE.CylinderGeometry(r * 0.85, r * 0.85, r * 0.12, 32), r * 0.95);
    add(new THREE.CylinderGeometry(r, r, r * 1.1, 32), r * 1.6);
    add(new THREE.CylinderGeometry(r * 0.92, r, r * 0.08, 32), r * 2.18);
  } else {
    add(new THREE.CylinderGeometry(r, r, 1.2, 40), 0.6);
    add(new THREE.CylinderGeometry(r * 0.62, r * 0.66, 1.6, 32), 1.6);
    add(new THREE.TorusGeometry(r * 0.8, Math.max(0.35, r * 0.05), 8, 40).rotateX(Math.PI / 2), 1.2);
  }
  return g;
}

/** How an extra box copy rests on the surface. */
export type Orient = "base" | "side" | "back" | "upside";
const ORIENTS: [Orient, string][] = [
  ["base", "On its base"],
  ["back", "Standing up"],
  ["side", "On its side"],
  ["upside", "Upside down"],
];
const ORIENT_EULER: Record<Orient, [number, number, number]> = {
  base: [0, 0, 0],
  back: [-Math.PI / 2, 0, 0],
  side: [0, 0, Math.PI / 2],
  upside: [Math.PI, 0, 0],
};
export type Pose = "closed" | "open" | "flat";

/** An extra copy of the box in the scene, in its own pose (shares the main box's materials). */
interface BoxCopy {
  id: number;
  holder: THREE.Group;
  group: THREE.Group;
  meshes: PanelMesh[];
  shadow: THREE.Mesh;
  t: number;
  tTarget: number;
  pose: Pose;
  orient: Orient;
  yaw: number;
}

/** Build the panel meshes of one box into `group`. */
function buildMeshes(dl: Dieline, group: THREE.Group, outerMat: THREE.Material, innerMat: THREE.Material, edgeMat: THREE.LineBasicMaterial): PanelMesh[] {
  return dl.panels.map((panel) => {
    const { geo, base } = panelGeometry(panel, dl, !!dl.deform);
    const outer = new THREE.Mesh(geo, outerMat);
    const inner = new THREE.Mesh(geo, innerMat);
    outer.userData.panelId = inner.userData.panelId = panel.id;
    // One shared surface: the outer mesh casts, both faces receive (the inside of an open box shades).
    outer.castShadow = true;
    outer.receiveShadow = inner.receiveShadow = true;
    const edgeBase = new Float32Array(panel.polygon.flatMap((q) => flat3(q)));
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(edgeBase), 3));
    const edge = new THREE.LineLoop(edgeGeo, edgeMat);
    edge.raycast = () => {};
    group.add(outer, inner, edge);
    const fits = (dl.fittings ?? []).filter((f) => f.panel === panel.id).map((f) => ({ f, obj: fittingObject(f) }));
    for (const x of fits) group.add(x.obj);
    return { panel, geo, base, outer, inner, edge, edgeBase, fits };
  });
}

function disposeMeshes(group: THREE.Group, meshes: PanelMesh[]) {
  for (const m of meshes) {
    group.remove(m.outer, m.inner, m.edge);
    for (const x of m.fits) {
      group.remove(x.obj);
      x.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    m.geo.dispose();
    m.edge.geometry.dispose();
  }
}

/** Fold the meshes to `fold` and centre the box in its group; returns the folded bounds. */
function bakeMeshes(dl: Dieline, meshes: PanelMesh[], fold: FoldState, group: THREE.Group) {
  const mats = panelTransforms(dl, fold);
  for (const m of meshes) {
    const M = meshMatrix(mats[m.panel.id], m.panel, fold.progress);
    const attr = m.geo.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < m.base.length; i += 3) {
      const w = deformPoint(dl, m.panel, M, applyPoint(M, [m.base[i], m.base[i + 1], m.base[i + 2]]), fold.progress);
      arr[i] = w[0];
      arr[i + 1] = w[1];
      arr[i + 2] = w[2];
    }
    attr.needsUpdate = true;
    m.geo.computeVertexNormals();
    m.geo.computeBoundingSphere();
    const eAttr = m.edge.geometry.getAttribute("position") as THREE.BufferAttribute;
    const eArr = eAttr.array as Float32Array;
    for (let i = 0; i < m.edgeBase.length; i += 3) {
      const w = deformPoint(dl, m.panel, M, applyPoint(M, [m.edgeBase[i], m.edgeBase[i + 1], 0]), fold.progress);
      eArr[i] = w[0];
      eArr[i + 1] = w[1];
      eArr[i + 2] = w[2];
    }
    eAttr.needsUpdate = true;
    m.edge.geometry.computeBoundingSphere();
    for (const { f, obj } of m.fits) {
      // Shown once the pack is (nearly) assembled; follows the deformed panel surface.
      obj.visible = fold.progress > 0.85;
      if (!obj.visible) continue;
      const at = deformPoint(dl, m.panel, M, applyPoint(M, flat3(f.at)), fold.progress);
      const nrm = new THREE.Vector3(...applyDir(M, [0, 0, 1])).normalize();
      const along = new THREE.Vector3(...applyDir(M, [f.dir[0], -f.dir[1], 0])).normalize();
      const yAxis = f.type === "spout" ? along : nrm;
      const zAxis = f.type === "spout" ? nrm : along;
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, new THREE.Vector3().crossVectors(xAxis, yAxis)));
      obj.position.set(at[0], at[1], at[2]);
    }
  }
  const b = foldedBounds(dl, fold);
  group.position.set(-b.center[0], -b.center[1], -b.center[2]);
  return b;
}

/** Build a triangulated, optionally subdivided panel geometry in flat 3D coords with sheet UVs. */
function panelGeometry(p: DielinePanel, dl: Dieline, subdivide: boolean) {
  const flat = (pts: Pt[]) => pts.map((q) => flat3(q).slice(0, 2) as [number, number]);
  const { pos, idx } = triangulatePanel(flat(p.polygon), p.holes.map(flat), subdivide);
  const uv: number[] = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / dl.width, 1 - -pos[i + 1] / dl.height);
  const geo = new THREE.BufferGeometry();
  const base = new Float32Array(pos);
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  return { geo, base };
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(20,24,32,0.42)");
  grad.addColorStop(0.55, "rgba(20,24,32,0.16)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Direction toward the key light: high and in front-right, so the soft shadow falls short, behind-left. */
const KEY_DIR = new THREE.Vector3(0.42, 0.78, 0.47).normalize();

/** Aim the key light at the box and size its shadow camera and the shadow floor to the box (radius r, floor y). */
function fitShadow(e: { key: THREE.DirectionalLight; ground: THREE.Mesh }, r: number, floor: number) {
  const reach = r * 2.2;
  e.key.position.copy(KEY_DIR).multiplyScalar(r * 6);
  e.key.target.position.set(0, 0, 0);
  const cam = e.key.shadow.camera;
  cam.left = cam.bottom = -reach;
  cam.right = cam.top = reach;
  cam.near = r * 2;
  cam.far = r * 10;
  cam.updateProjectionMatrix();
  e.ground.position.set(0, floor - 0.2, 0);
  // A disc inside the shadow camera's footprint: past its edge the shadow map reads as a hard line.
  e.ground.scale.set(reach * 0.95, reach * 0.95, 1);
}

export const BoxPreview = forwardRef<BoxPreviewHandle, Props>(function BoxPreview(props, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  // 0 = closed, lid opens first, then panels unfold one by one, 1 = flat dieline.
  const [openAmt, setOpenAmt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [spin, setSpin] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  /** Extra box copies shown in the scene (UI mirror of the engine's list). */
  const [copies, setCopies] = useState<{ id: number; pose: Pose; orient: Orient }[]>([]);
  const [arrange, setArrange] = useState(false);
  const [menu, setMenu] = useState<"mockup" | "background" | null>(null);
  /** Surface the box sits on: a preset id or `photo:<index>`. */
  const [bg, setBg] = useState<string>(() => {
    try {
      return localStorage.getItem(BG_KEY) ?? "studio";
    } catch {
      return "studio";
    }
  });
  const [photos, setPhotos] = useState<string[]>(() => loadPhotos());
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoImg = useRef<HTMLImageElement | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const edgeMat = useRef<THREE.LineBasicMaterial | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // All three.js state lives in one mutable object, created once.
  const eng = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    /** Everything that sits on the surface; shifted so the arrangement stays centred. */
    world: THREE.Group;
    /** Positions/turns the main box (identity unless arranged). */
    holder0: THREE.Group;
    group: THREE.Group;
    shadow: THREE.Mesh;
    /** Invisible floor that only shows the cast shadow (works over photo backdrops and transparent exports). */
    ground: THREE.Mesh;
    /** Key light; casts the soft floor shadow and the shading inside an open box. */
    key: THREE.DirectionalLight;
    copies: BoxCopy[];
    nextCopyId: number;
    /** Surface height (top of the floor) in scene units. */
    floorY: number;
    /** Framing radius of the main box alone. */
    baseRadius: number;
    arrange: boolean;
    /** True once the user has dragged a box by hand; the row is then left as they placed it. */
    moved: boolean;
    drag: { target: THREE.Group; start: THREE.Vector3; pos0: THREE.Vector3 } | null;
    outerMat: THREE.MeshPhysicalMaterial;
    outerU: IblUniforms;
    softbox: THREE.RectAreaLight;
    innerMat: THREE.MeshStandardMaterial;
    colorCanvas: HTMLCanvasElement;
    finishCanvas: HTMLCanvasElement;
    coatCanvas: HTMLCanvasElement;
    insideCanvas: HTMLCanvasElement;
    insideTex: THREE.CanvasTexture | null;
    coatTex: THREE.CanvasTexture | null;
    colorTex: THREE.CanvasTexture | null;
    finishTex: THREE.CanvasTexture | null;
    meshes: PanelMesh[];
    fold: FoldState;
    t: number;
    tTarget: number;
    play: boolean;
    /** Camera distances that frame the box shut, with the lid open, and as the flat sheet. */
    dShut: number;
    dClosed: number;
    dFlat: number;
    /** Framing radii of the box shut and with its lid open. */
    rShut: number;
    rOpen: number;
    onT: (t: number, done: boolean) => void;
    dirty: boolean;
    texDirty: boolean;
    /** `u0`: open amount when the glide started; the glide's distance then follows the box as it folds. */
    camAnim: { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur?: number; u0?: number } | null;
    radius: number;
    raf: number;
    /** Shaders compiled; nothing is drawn before this so the page never freezes on a half-built frame. */
    ready: boolean;
    compiling: boolean;
    dieline: Dieline | null;
  } | null>(null);

  // ---------------------------------------------------------------- setup
  useEffect(() => {
    const host = hostRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Soft (blurred) shadow maps: the box casts a real shadow on the floor and into itself.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    // A small environment map is plenty for soft product lighting and keeps start-up fast.
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, { size: 128 }).texture;
    // Studio lighting: moderate ambient + key + fill so each face of a white box gets its own shade.
    // Diffuse and reflected environment light are scaled separately in the shaders (see iblPatch),
    // so reflections can be strong enough for foil and gloss without washing out white board.
    scene.environmentIntensity = 1;
    const fill = new THREE.DirectionalLight(0xdfe6f2, 0.45);
    fill.position.set(-500, 150, 200);
    scene.add(fill);
    const key = new THREE.DirectionalLight(0xffffff, 1.25);
    key.position.set(300, 500, 400);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 7;
    key.shadow.blurSamples = 20;
    key.shadow.bias = -0.0004;
    scene.add(key, key.target);
    scene.add(new THREE.AmbientLight(0xffffff, 0.12));
    // Studio softbox for gloss lamination: kept opposite the camera and as high, so the top of the
    // box mirrors it as a moving highlight. Off (intensity 0) for uncoated and matte finishes.
    RectAreaLightUniformsLib.init();
    const softbox = new THREE.RectAreaLight(0xffffff, 0, 1, 1);
    scene.add(softbox);
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 20000);
    camera.position.set(400, 300, 600);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 2.2;
    controls.enablePan = false;
    const world = new THREE.Group();
    scene.add(world);
    const holder0 = new THREE.Group();
    world.add(holder0);
    const group = new THREE.Group();
    holder0.add(group);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    holder0.add(shadow);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.ShadowMaterial({ color: 0x1a1d24, opacity: 0.3, depthWrite: false }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.raycast = () => {};
    holder0.add(ground);
    // Faces are pushed back slightly so the edge outlines always draw on top.
    const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    const outerMat = new THREE.MeshPhysicalMaterial({
      roughness: 1,
      metalness: 1,
      side: THREE.FrontSide,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      ...offset,
    });
    // Thin single-sided panels: cast from both faces so every panel throws a shadow.
    outerMat.shadowSide = THREE.DoubleSide;
    const outerU = iblUniforms(0.5, 1.6, 0.85);
    outerMat.onBeforeCompile = iblPatch(outerU);
    const innerMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.BackSide, ...offset });
    innerMat.onBeforeCompile = iblPatch(iblUniforms(0.5, 0.5, 0.5));
    edgeMat.current = new THREE.LineBasicMaterial({ color: 0x1b2230, transparent: true, opacity: 0.28 });
    eng.current = {
      renderer,
      scene,
      camera,
      controls,
      world,
      holder0,
      group,
      shadow,
      ground,
      key,
      copies: [],
      nextCopyId: 2,
      floorY: 0,
      baseRadius: 300,
      arrange: false,
      moved: false,
      drag: null,
      outerMat,
      outerU,
      softbox,
      innerMat,
      colorCanvas: document.createElement("canvas"),
      finishCanvas: document.createElement("canvas"),
      coatCanvas: document.createElement("canvas"),
      insideCanvas: document.createElement("canvas"),
      insideTex: null,
      coatTex: null,
      colorTex: null,
      finishTex: null,
      meshes: [],
      fold: { progress: 1, open: 0 },
      t: 0,
      tTarget: 0,
      play: false,
      dShut: 600,
      dClosed: 600,
      dFlat: 900,
      rShut: 300,
      rOpen: 300,
      onT: () => {},
      dirty: true,
      texDirty: true,
      camAnim: null,
      radius: 300,
      raf: 0,
      ready: false,
      compiling: false,
      dieline: null,
    };
    const e = eng.current;

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (e.dieline) {
        // Keep the whole box in frame for the new shape (never zooms in on the user).
        setFraming(e.dieline);
        const want = fitT(e.t);
        if (camera.position.length() < want * 0.98) camera.position.setLength(want);
      }
      e.dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const rayAt = (ev: { clientX: number; clientY: number }) => {
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      return ray;
    };
    /** The box (main or copy) under the pointer, by its holder. */
    const boxAt = (ev: { clientX: number; clientY: number }): THREE.Group | null => {
      const owners = new Map<THREE.Object3D, THREE.Group>();
      for (const m of e.meshes) owners.set(m.outer, holder0).set(m.inner, holder0);
      for (const c of e.copies) for (const m of c.meshes) owners.set(m.outer, c.holder).set(m.inner, c.holder);
      const hit = rayAt(ev).intersectObjects([...owners.keys()])[0];
      return hit ? owners.get(hit.object) ?? null : null;
    };
    const floorPoint = (ev: { clientX: number; clientY: number }) => {
      const p = new THREE.Vector3();
      return rayAt(ev).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -e.floorY), p) ? p : null;
    };

    // Click (without drag) on a panel selects it in the editor. In Arrange mode, dragging a box moves it.
    let down: { x: number; y: number } | null = null;
    const onDown = (ev: PointerEvent) => {
      down = { x: ev.clientX, y: ev.clientY };
      if (!e.arrange) return;
      const target = boxAt(ev);
      const start = target && floorPoint(ev);
      if (!target || !start) return;
      e.drag = { target, start, pos0: target.position.clone() };
      controls.enabled = false;
      renderer.domElement.setPointerCapture(ev.pointerId);
    };
    const onMove = (ev: PointerEvent) => {
      if (!e.drag) return;
      const p = floorPoint(ev);
      if (!p) return;
      e.drag.target.position.set(e.drag.pos0.x + p.x - e.drag.start.x, e.drag.pos0.y, e.drag.pos0.z + p.z - e.drag.start.z);
      e.moved = true;
      placeCopyShadows();
      e.dirty = true;
    };
    const onUp = (ev: PointerEvent) => {
      if (e.drag) {
        e.drag = null;
        controls.enabled = true;
        return;
      }
      if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 4) return;
      const hit = rayAt(ev).intersectObjects(e.meshes.flatMap((m) => [m.outer, m.inner]))[0];
      if (hit) propsRef.current.onPickPanel?.(hit.object.userData.panelId);
    };
    // Arrange mode: scrolling over a box turns it (and doesn't zoom).
    const onWheel = (ev: WheelEvent) => {
      if (!e.arrange) return;
      const target = boxAt(ev);
      if (!target) return;
      ev.preventDefault();
      ev.stopPropagation();
      turnBox(target, ev.deltaY > 0 ? 15 : -15);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    host.addEventListener("wheel", onWheel, { capture: true, passive: false });

    let last = performance.now();
    const loop = (now: number) => {
      e.raf = requestAnimationFrame(loop);
      // Real elapsed time (capped) so animations take the same time on slow devices.
      const dt = Math.min(0.3, (now - last) / 1000);
      last = now;
      // Open/close animation: constant speed when playing, quick follow when scrubbing.
      const d = e.tTarget - e.t;
      if (Math.abs(d) > 1e-4) {
        const prevT = e.t;
        if (e.play) e.t += Math.sign(d) * Math.min(Math.abs(d), dt / 2.8);
        else e.t += Math.abs(d) < 0.002 ? d : d * (1 - Math.pow(0.0005, dt));
        e.fold = foldFromOpenAmount(e.dieline!, e.t);
        bake();
        // Pull the camera back as the box unfolds so the whole sheet stays in view.
        if (!e.camAnim) {
          const len = camera.position.length() * (fitT(e.t) / fitT(prevT));
          camera.position.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, len)));
        }
        const done = Math.abs(e.tTarget - e.t) <= 1e-4;
        if (done) {
          e.play = false;
          relayout();
        }
        e.onT(e.t, done);
      }
      // Extra boxes fold to their own poses at the same speed.
      let settled = false;
      for (const c of e.copies) {
        const dc = c.tTarget - c.t;
        if (Math.abs(dc) > 1e-4) {
          c.t += Math.sign(dc) * Math.min(Math.abs(dc), dt / 1.6);
          bakeCopy(c);
          if (Math.abs(c.tTarget - c.t) <= 1e-4) settled = true;
        }
      }
      // A box that changed pose changed size: re-space the row (unless boxes were placed by hand).
      if (settled) relayout();
      if (e.texDirty) updateTextures();
      if (e.camAnim) {
        // Orbit around the box (rotate direction, ease distance) so view changes never cut through it.
        const a = e.camAnim;
        const t = Math.min(1, (now - a.t0) / (a.dur ?? 550));
        const s = t * t * (3 - 2 * t);
        const d0 = a.from.clone().normalize(), d1 = a.to.clone().normalize();
        const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(d0, d1), s);
        // If the box is folding meanwhile, scale the whole glide with it so the framing stays right.
        const k = a.u0 === undefined ? 1 : fitT(e.t) / fitT(a.u0);
        const len = (a.from.length() + (a.to.length() - a.from.length()) * s) * k;
        camera.position.copy(d0.applyQuaternion(q).multiplyScalar(len));
        if (t >= 1) e.camAnim = null;
        e.dirty = true;
      }
      if (!e.ready) return;
      if (controls.update() || e.dirty || controls.autoRotate) {
        placeSoftbox(e);
        renderer.render(scene, camera);
        e.dirty = false;
      }
    };
    e.raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(e.raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      host.removeEventListener("wheel", onWheel, { capture: true });
      controls.dispose();
      e.meshes.forEach((m) => m.geo.dispose());
      e.copies.forEach((c) => disposeMeshes(c.group, c.meshes));
      e.colorTex?.dispose();
      e.finishTex?.dispose();
      outerMat.dispose();
      innerMat.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      eng.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Camera distance that frames the box at open amount `t` (0 shut, lid opening, then unfolding to 1 flat). */
  function fitT(t: number) {
    const e = eng.current!;
    const a = e.dieline?.hasOpenState ? 0.3 : 0;
    if (t < a) {
      const l = t / a;
      return e.dShut + (e.dClosed - e.dShut) * l * l * (3 - 2 * l);
    }
    return e.dClosed + (e.dFlat - e.dClosed) * unfoldOf(t);
  }

  /** Product-shot framing (like a studio photo): the box fills most of the view; never cut off. */
  function setFraming(dl: Dieline) {
    const e = eng.current!;
    e.dShut = fitDistance(e.rShut, e.camera) * FIT_BOX;
    e.dClosed = fitDistance(Math.max(e.rShut, e.rOpen), e.camera) * FIT_BOX;
    e.dFlat = fitDistance(Math.hypot(dl.width, dl.height) / 2, e.camera) * FIT_SHEET;
  }

  function unfoldOf(t: number) {
    const e = eng.current;
    const a = e?.dieline?.hasOpenState ? 0.3 : 0;
    const u = Math.max(0, (t - a) / (1 - a));
    return u * u * (3 - 2 * u);
  }

  // ---------------------------------------------------------------- geometry
  function bake() {
    const e = eng.current;
    if (!e || !e.dieline) return;
    const b = bakeMeshes(e.dieline, e.meshes, e.fold, e.group);
    // As it unfolds, the box lies down: the flat sheet rests on the floor printed side up, like a
    // dieline on a table. It also lifts a little, so the sheet still casts a visible soft shadow.
    const lay = -(Math.PI / 2) * (1 - e.fold.progress);
    e.group.rotation.x = lay;
    e.group.position.applyAxisAngle(X_AXIS, lay);
    const [c, sn] = [Math.abs(Math.cos(lay)), Math.abs(Math.sin(lay))];
    const sizeY = c * b.size[1] + sn * b.size[2];
    const sizeZ = sn * b.size[1] + c * b.size[2];
    const sheet = Math.hypot(e.dieline.width, e.dieline.height);
    const floor = -sizeY / 2 - 0.5 - (1 - e.fold.progress) * sheet * 0.03;
    e.shadow.position.set(0, floor, 0);
    const foot = Math.max(b.size[0], sizeZ, 40) * 1.7;
    e.shadow.scale.set(foot, foot, 1);
    e.shadow.visible = e.fold.progress > 0.6;
    fitShadow(e, Math.max(Math.hypot(...b.size) / 2, 20), floor);
    // Outlines read as crease lines on the flat sheet but fade to faint seams on the assembled box.
    if (edgeMat.current) edgeMat.current.opacity = 0.07 + 0.25 * (1 - e.fold.progress);
    e.dirty = true;
  }

  /**
   * The soft shadow is nearly transparent, and reading it back from WebGL un-premultiplies its colour
   * into noise. Give those faint pixels the shadow colour so viewers that ignore alpha stay clean.
   */
  function cleanShadowPixels(c: HTMLCanvasElement) {
    const g = c.getContext("2d")!;
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0 && d[i + 3] < 200) {
        d[i] = 0x1a;
        d[i + 1] = 0x1d;
        d[i + 2] = 0x24;
      }
    }
    g.putImageData(img, 0, 0);
  }

  /** Crop a transparent render to its visible pixels (box + soft shadow), with a small margin. */
  function trimTransparent(src: HTMLCanvasElement): HTMLCanvasElement {
    const { width: w, height: h } = src;
    const data = src.getContext("2d")!.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[row + x * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return src;
    const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06);
    x0 = Math.max(0, x0 - pad);
    y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad);
    y1 = Math.min(h - 1, y1 + pad);
    const out = document.createElement("canvas");
    out.width = x1 - x0 + 1;
    out.height = y1 - y0 + 1;
    out.getContext("2d")!.drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  // ---------------------------------------------------------------- extra boxes
  /** Open amount for a pose: lid open where the style has one, otherwise part-unfolded. */
  function poseT(pose: Pose) {
    const dl = eng.current?.dieline;
    return pose === "closed" ? 0 : pose === "flat" ? 1 : dl?.hasOpenState ? 0.3 : 0.55;
  }

  /** Fold a copy, apply its orientation and turn, and rest it on the surface. */
  function bakeCopy(c: BoxCopy) {
    const e = eng.current;
    if (!e?.dieline) return;
    bakeMeshes(e.dieline, c.meshes, foldFromOpenAmount(e.dieline, c.t), c.group);
    const flat = c.t > 0.99;
    // A flat sheet lies on the surface whatever the chosen orientation.
    const [rx, ry, rz] = flat ? [-Math.PI / 2, 0, 0] : ORIENT_EULER[c.orient];
    c.holder.rotation.set(0, 0, 0);
    c.holder.updateMatrix();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "XYZ"));
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (c.yaw * Math.PI) / 180);
    c.holder.quaternion.copy(yaw.multiply(q));
    seat(c.holder, c.group);
    placeCopyShadows();
    e.dirty = true;
  }

  /** Put the lowest point of a box on the surface. */
  function seat(holder: THREE.Group, group: THREE.Group) {
    const e = eng.current!;
    holder.position.y = 0;
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    holder.position.y = e.floorY - (box.min.y - e.world.position.y);
  }

  function placeCopyShadows() {
    const e = eng.current;
    if (!e) return;
    for (const c of e.copies) {
      c.holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(c.group);
      const size = box.getSize(new THREE.Vector3());
      const foot = Math.max(size.x, size.z, 40) * 1.6;
      c.shadow.position.set(c.holder.position.x, e.floorY + 0.2, c.holder.position.z);
      c.shadow.scale.set(foot, foot, 1);
    }
  }

  function turnBox(holder: THREE.Group, deg: number) {
    const e = eng.current;
    if (!e) return;
    const c = e.copies.find((x) => x.holder === holder);
    if (c) {
      c.yaw = (c.yaw + deg + 360) % 360;
      bakeCopy(c);
      relayout();
    } else {
      holder.rotation.y += (deg * Math.PI) / 180;
      e.moved = true;
      e.dirty = true;
    }
    syncCopies();
  }

  /** Line every box up in a row (main box first), each turned to face the camera. */
  function layoutRow() {
    const e = eng.current;
    if (!e) return;
    e.holder0.position.set(0, 0, 0);
    e.holder0.rotation.set(0, 0, 0);
    e.world.position.set(0, 0, 0);
    e.world.updateMatrixWorld(true);
    let right = new THREE.Box3().setFromObject(e.group).max.x;
    const gap = Math.max(20, e.baseRadius * 0.25);
    for (const c of e.copies) {
      c.holder.position.x = 0;
      c.holder.position.z = 0;
      bakeCopy(c);
      c.holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(c.group);
      c.holder.position.x = right + gap - box.min.x;
      right = c.holder.position.x + box.max.x;
      c.holder.position.z = 0;
    }
    placeCopyShadows();
    reframe();
  }

  /** Re-space the row after a box changed size, unless the user has placed boxes by hand. */
  function relayout() {
    const e = eng.current;
    if (!e || !e.copies.length) return;
    if (e.moved) placeCopyShadows();
    else layoutRow();
  }

  /** Centre the arrangement and pull the camera back far enough to see every box. */
  function reframe() {
    const e = eng.current;
    if (!e) return;
    if (!e.copies.length) {
      e.world.position.set(0, 0, 0);
      e.radius = e.baseRadius;
    } else {
      e.world.position.set(0, 0, 0);
      e.world.updateMatrixWorld(true);
      const box = new THREE.Box3();
      box.expandByObject(e.group);
      for (const c of e.copies) box.expandByObject(c.group);
      const center = box.getCenter(new THREE.Vector3());
      e.world.position.set(-center.x, 0, -center.z);
      e.radius = Math.max(e.baseRadius, box.getSize(new THREE.Vector3()).length() / 2);
    }
    if (e.copies.length) e.dClosed = fitDistance(e.radius, e.camera) * 1.05;
    else if (e.dieline) setFraming(e.dieline);
    e.controls.maxDistance = Math.max(e.controls.maxDistance, e.dClosed * 3);
    const from = e.camera.position.clone();
    const want = e.copies.length ? e.dClosed : fitT(e.t);
    e.camAnim = { from, to: from.clone().setLength(want), t0: performance.now() };
    e.dirty = true;
  }

  function syncCopies() {
    const e = eng.current;
    setCopies(e ? e.copies.map((c) => ({ id: c.id, pose: c.pose, orient: c.orient })) : []);
  }

  const removeCopy = (id: number) => {
    const e = eng.current;
    if (!e) return;
    const c = e.copies.find((x) => x.id === id);
    if (!c) return;
    disposeMeshes(c.group, c.meshes);
    e.world.remove(c.holder, c.shadow);
    e.copies = e.copies.filter((x) => x !== c);
    if (!e.copies.length) {
      setArrange(false);
      e.moved = false;
      e.holder0.position.set(0, 0, 0);
      e.holder0.rotation.set(0, 0, 0);
    }
    layoutRow();
    syncCopies();
  };

  const setCopyPose = (id: number, pose: Pose) => {
    const c = eng.current?.copies.find((x) => x.id === id);
    if (!c) return;
    c.pose = pose;
    c.tTarget = poseT(pose);
    syncCopies();
  };

  const turnCopy = (id: number, deg: number) => {
    const c = eng.current?.copies.find((x) => x.id === id);
    if (c) turnBox(c.holder, deg);
  };

  const setCopyOrient = (id: number, orient: Orient) => {
    const c = eng.current?.copies.find((x) => x.id === id);
    if (!c) return;
    c.orient = orient;
    bakeCopy(c);
    relayout();
    syncCopies();
  };

  function updateTextures() {
    const e = eng.current;
    const p = propsRef.current;
    if (!e || !e.dieline) return;
    e.texDirty = false;
    const dl = e.dieline;
    const max = Math.min(TEX_MAX, e.renderer.capabilities.maxTextureSize);
    const px = Math.min(max / dl.width, max / dl.height, 8);
    const W = Math.round(dl.width * px), H = Math.round(dl.height * px);
    for (const c of [e.colorCanvas, e.finishCanvas, e.coatCanvas, e.insideCanvas]) {
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
        e.colorTex?.dispose();
        e.finishTex?.dispose();
        e.coatTex?.dispose();
        e.insideTex?.dispose();
        e.colorTex = null;
      }
    }
    renderDesign(e.colorCanvas.getContext("2d")!, dl, p.design, p.catalog, p.sources, { pxPerMm: px, mode: "color", board: true });
    renderDesign(e.finishCanvas.getContext("2d")!, dl, p.design, p.catalog, p.sources, { pxPerMm: px, mode: "finish", board: true });
    renderDesign(e.coatCanvas.getContext("2d")!, dl, p.design, p.catalog, p.sources, { pxPerMm: px, mode: "coat", board: true });
    // Interior: rendered on the mirrored (inside) frame and mapped back with a mirrored texture.
    const material = p.catalog.materials.find((m) => m.id === p.design.materialId) ?? p.catalog.materials[0];
    renderDesign(e.insideCanvas.getContext("2d")!, mirrorDieline(dl), surfaceView(p.design, "inside"), p.catalog, p.sources, {
      pxPerMm: px,
      mode: "color",
      board: true,
      boardColor: material?.insideColor,
    });
    if (!e.colorTex) {
      e.colorTex = new THREE.CanvasTexture(e.colorCanvas);
      e.colorTex.colorSpace = THREE.SRGBColorSpace;
      e.colorTex.anisotropy = e.renderer.capabilities.getMaxAnisotropy();
      e.finishTex = new THREE.CanvasTexture(e.finishCanvas);
      e.finishTex.colorSpace = THREE.NoColorSpace;
      e.outerMat.map = e.colorTex;
      e.outerMat.roughnessMap = e.finishTex;
      e.outerMat.metalnessMap = e.finishTex;
      e.outerMat.bumpMap = e.finishTex;
      e.coatTex = new THREE.CanvasTexture(e.coatCanvas);
      e.coatTex.colorSpace = THREE.NoColorSpace;
      e.outerMat.clearcoatMap = e.coatTex;
      e.outerMat.needsUpdate = true;
      e.insideTex = new THREE.CanvasTexture(e.insideCanvas);
      e.insideTex.colorSpace = THREE.SRGBColorSpace;
      e.insideTex.anisotropy = e.renderer.capabilities.getMaxAnisotropy();
      e.insideTex.wrapS = THREE.RepeatWrapping;
      e.insideTex.repeat.set(-1, 1);
      e.insideTex.offset.set(1, 0);
      e.innerMat.map = e.insideTex;
      e.innerMat.needsUpdate = true;
    } else {
      e.colorTex.needsUpdate = true;
      e.finishTex!.needsUpdate = true;
      e.coatTex!.needsUpdate = true;
      e.insideTex!.needsUpdate = true;
    }
    // Lamination look. Uncoated board is the reference; matte film is flatter and slightly
    // softer, gloss film deepens colour, adds a clear coat and mirrors the studio softbox.
    const lam = finishById(p.catalog, p.design.laminationId)?.effect;
    const look = LAM_LOOK[lam ?? "none"] ?? LAM_LOOK.none;
    e.outerU.uIblSpecular.value = look.spec;
    e.outerU.uIblCoat.value = look.coat;
    e.outerU.uTone.value = look.tone;
    e.outerMat.clearcoatRoughness = 0.06;
    e.softbox.intensity = look.softbox;
    // Soft-touch: a faint velvet sheen at grazing angles, without greying the print.
    e.outerMat.sheen = lam === "soft-touch" ? 0.35 : 0;
    e.outerMat.sheenRoughness = 0.85;
    e.outerMat.sheenColor.set(0xd0d0d0);
    e.outerMat.bumpScale = 7;
    e.innerMat.color.set(0xffffff);
    e.dirty = true;
  }

  // Rebuild meshes when the dieline changes.
  useEffect(() => {
    const e = eng.current;
    if (!e) return;
    const dl = props.dieline;
    disposeMeshes(e.group, e.meshes);
    e.meshes = buildMeshes(dl, e.group, e.outerMat, e.innerMat, edgeMat.current!);
    const prev = e.dieline;
    e.dieline = dl;
    e.fold = foldFromOpenAmount(dl, e.t);
    e.texDirty = true;
    bake();
    // Fit the camera when the style changes or the size changes a lot.
    const closed = foldedBounds(dl, { progress: 1, open: 0 });
    const open = dl.hasOpenState ? foldedBounds(dl, { progress: 1, open: 1 }) : closed;
    const radius = Math.max(Math.hypot(...closed.size), Math.hypot(...open.size) * 0.85) / 2;
    // Height counts a little extra: the toolbar and view buttons overlay the top and bottom of the view.
    const frameR = (sz: Vec3) => Math.hypot(sz[0], sz[1] * 1.2, sz[2]) / 2;
    e.rShut = frameR(closed.size);
    e.rOpen = frameR(open.size);
    setFraming(dl);
    const dist = fitT(e.t);
    e.controls.minDistance = radius * 1.2;
    e.controls.maxDistance = Math.max(dl.width, dl.height) * 3 + dist;
    if (!prev || prev.templateId !== dl.templateId || Math.abs(radius - e.baseRadius) / e.baseRadius > 0.25) {
      const dir = prev?.templateId === dl.templateId ? e.camera.position.clone().normalize() : new THREE.Vector3(...VIEW_DIRS.hero).normalize();
      const to = dir.multiplyScalar(dist);
      // Glide to the new framing instead of jumping (first load snaps).
      if (prev && e.ready) e.camAnim = { from: e.camera.position.clone(), to, t0: performance.now() };
      else e.camera.position.copy(to);
      e.controls.target.set(0, 0, 0);
    }
    e.radius = e.baseRadius = radius;
    e.floorY = -closed.size[1] / 2;
    // Extra boxes take the new shape too, in the same poses.
    if (e.copies.length) {
      for (const c of e.copies) {
        disposeMeshes(c.group, c.meshes);
        c.meshes = buildMeshes(dl, c.group, e.outerMat, e.innerMat, edgeMat.current!);
        c.t = c.tTarget = poseT(c.pose);
      }
      layoutRow();
    }
    // Compile shaders once, in parallel where the browser supports it, before the first frame.
    if (!e.ready && !e.compiling) {
      e.compiling = true;
      if (e.texDirty) updateTextures();
      const done = () => {
        e.ready = true;
        e.dirty = true;
        setReady(true);
      };
      e.renderer.compileAsync(e.scene, e.camera).then(done, done);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.dieline]);

  // Re-texture on design or asset changes.
  useEffect(() => {
    if (eng.current) eng.current.texDirty = true;
  }, [props.design, props.version, props.catalog]);

  // Keep the slider in sync with the animation (React state only; the loop owns the geometry).
  useEffect(() => {
    const e = eng.current;
    if (!e) return;
    let last = 0;
    e.onT = (t, done) => {
      const now = performance.now();
      if (done || now - last > 30) {
        last = now;
        setOpenAmt(t);
      }
      if (done) {
        setPlaying(false);
        if (t >= 0.999) goTo("flat");
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (eng.current) eng.current.controls.autoRotate = spin;
  }, [spin]);

  useEffect(() => {
    const e = eng.current;
    if (!e) return;
    e.arrange = arrange;
    if (arrange) setSpin(false);
  }, [arrange]);

  // Keep the chosen photo decoded for mockup export; fall back to the studio backdrop if it is gone.
  const photoIdx = bg.startsWith("photo:") ? Number(bg.slice(6)) : -1;
  const photoUrl = photoIdx >= 0 ? photos[photoIdx] : undefined;
  useEffect(() => {
    if (photoIdx >= 0 && !photoUrl) {
      setBg("studio");
      return;
    }
    if (!photoUrl) {
      photoImg.current = null;
      return;
    }
    const img = new Image();
    img.src = photoUrl;
    photoImg.current = img;
  }, [photoIdx, photoUrl]);

  // Close the mockup/background menu on Escape or a click elsewhere.
  useEffect(() => {
    if (!menu) return;
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && setMenu(null);
    const onDown = (ev: PointerEvent) => !(ev.target as HTMLElement).closest(".scene-menu, .scene-bar") && setMenu(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [menu]);

  // Designing the interior: open the box so the inside faces are visible.
  useEffect(() => {
    const e = eng.current;
    if (!e || props.side !== "inside") return;
    const target = props.dieline.hasOpenState ? 0.3 : 0.55;
    if (e.t < target - 0.01) playTo(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.side]);

  /** Smooth zoom for the +/- buttons (factor < 1 zooms in). */
  const zoomBy = (factor: number) => {
    const e = eng.current;
    if (!e) return;
    const from = e.camera.position.clone();
    const len = Math.max(e.controls.minDistance, Math.min(e.controls.maxDistance, from.length() * factor));
    e.camAnim = { from, to: from.clone().setLength(len), t0: performance.now(), dur: 220 };
  };

  const goTo = (v: ViewName) => {
    const e = eng.current;
    if (!e) return;
    // Frame the box as it is now; if it is still folding, the loop keeps the distance in step.
    const u0 = e.t;
    const to = new THREE.Vector3(...VIEW_DIRS[v]).normalize().multiplyScalar(fitT(u0));
    e.camAnim = { from: e.camera.position.clone(), to, t0: performance.now(), u0 };
    e.controls.target.set(0, 0, 0);
  };

  /** Animate to an open amount (0 closed … 1 flat). */
  const playTo = (t: number) => {
    const e = eng.current;
    if (!e) return;
    e.tTarget = t;
    e.play = true;
    setPlaying(true);
    setSpin(false);
    if (t < e.t && e.t > 0.9) goTo("hero");
  };
  const scrub = (t: number) => {
    const e = eng.current;
    if (!e) return;
    e.tTarget = t;
    e.play = false;
    setPlaying(false);
    setOpenAmt(t);
  };
  const lidEnd = props.dieline.hasOpenState ? 0.3 : 0;
  const stage = openAmt < 0.01 ? "Closed" : lidEnd && openAmt <= lidEnd + 0.01 ? "Lid open" : openAmt > 0.99 ? "Flat dieline" : "Unfolding";
  const toggle = () => (playing ? scrub(openAmt) : playTo(openAmt > 0.5 ? 0 : 1));

  useImperativeHandle(ref, () => ({
    capture(views, width, height) {
      const e = eng.current;
      if (!e) return [];
      if (e.texDirty) updateTextures();
      const saved = { pos: e.camera.position.clone(), aspect: e.camera.aspect, size: e.renderer.getSize(new THREE.Vector2()), pr: e.renderer.getPixelRatio() };
      // Product shots show the main box alone, in its standard position, whatever the scene arrangement.
      const scene0 = { world: e.world.position.clone(), pos: e.holder0.position.clone(), rot: e.holder0.rotation.clone(), radius: e.radius };
      e.copies.forEach((c) => (c.holder.visible = c.shadow.visible = false));
      e.world.position.set(0, 0, 0);
      e.holder0.position.set(0, 0, 0);
      e.holder0.rotation.set(0, 0, 0);
      e.radius = e.baseRadius;
      e.fold = { progress: 1, open: 0 };
      bake();
      e.renderer.setPixelRatio(1);
      e.renderer.setSize(width, height, false);
      e.camera.aspect = width / height;
      e.camera.updateProjectionMatrix();
      const out: string[] = [];
      for (const v of views) {
        e.camera.position.copy(new THREE.Vector3(...VIEW_DIRS[v]).normalize().multiplyScalar(fitDistance(e.radius, e.camera) * 0.98));
        e.camera.lookAt(0, 0, 0);
        placeSoftbox(e);
        e.renderer.render(e.scene, e.camera);
        out.push(e.renderer.domElement.toDataURL("image/png"));
      }
      e.renderer.setPixelRatio(saved.pr);
      e.renderer.setSize(saved.size.x, saved.size.y);
      e.camera.aspect = saved.aspect;
      e.camera.updateProjectionMatrix();
      e.camera.position.copy(saved.pos);
      e.copies.forEach((c) => (c.holder.visible = c.shadow.visible = true));
      e.world.position.copy(scene0.world);
      e.holder0.position.copy(scene0.pos);
      e.holder0.rotation.copy(scene0.rot);
      e.radius = scene0.radius;
      e.fold = foldFromOpenAmount(e.dieline!, e.t);
      bake();
      return out;
    },
  }));

  /** Render the current 3D view at `scale`× its on-screen size, over the chosen background or transparent. */
  const downloadMockup = (transparent: boolean) => {
    const e = eng.current;
    if (!e || !ready) return;
    if (e.texDirty) updateTextures();
    const host = hostRef.current!;
    const scale = Math.min(3, 3200 / Math.max(host.clientWidth, host.clientHeight, 1));
    const w = Math.round(host.clientWidth * scale), h = Math.round(host.clientHeight * scale);
    const savedSize = e.renderer.getSize(new THREE.Vector2()), pr = e.renderer.getPixelRatio();
    e.renderer.setPixelRatio(1);
    e.renderer.setSize(w, h, false);
    placeSoftbox(e);
    e.renderer.render(e.scene, e.camera);
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const g = out.getContext("2d")!;
    if (!transparent) {
      if (bg.startsWith("photo:")) {
        const img = photoImg.current;
        if (img?.complete && img.naturalWidth) drawCover(g, img as HTMLImageElement & { width: number; height: number }, w, h);
      } else drawCover(g, backdropCanvas(bg), w, h);
    }
    g.drawImage(e.renderer.domElement, 0, 0, w, h);
    e.renderer.setPixelRatio(pr);
    e.renderer.setSize(savedSize.x, savedSize.y);
    e.dirty = true;
    if (transparent) cleanShadowPixels(out);
    const file = transparent ? trimTransparent(out) : out;
    file.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      const name = (propsRef.current.design.name || "box").replace(/[^\w-]+/g, "-").slice(0, 40);
      a.download = `${name}-mockup${transparent ? "-transparent" : ""}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");
    setMenu(null);
  };

  const resetView = () => {
    const e = eng.current;
    if (!e) return;
    e.moved = false;
    if (e.copies.length) layoutRow();
    else {
      e.holder0.position.set(0, 0, 0);
      e.holder0.rotation.set(0, 0, 0);
    }
    setSpin(false);
    goTo("hero");
  };

  const pickBackground = (id: string) => {
    setBg(id);
    try {
      localStorage.setItem(BG_KEY, id);
    } catch {
      /* storage blocked */
    }
  };

  const addPhoto = async (file: File) => {
    try {
      const url = await photoToDataUrl(file);
      const next = [url, ...photos].slice(0, MAX_BACKDROP_PHOTOS);
      if (!savePhotos(next)) throw new Error("This browser has no room to keep the photo. Remove one and try again.");
      setPhotos(next);
      pickBackground(`photo:${0}`);
    } catch (err) {
      setPhotoError((err as Error).message);
    }
  };

  const removePhoto = (i: number) => {
    const next = photos.filter((_, j) => j !== i);
    savePhotos(next);
    setPhotos(next);
    if (bg === `photo:${i}`) pickBackground("studio");
    else if (bg.startsWith("photo:") && Number(bg.slice(6)) > i) pickBackground(`photo:${Number(bg.slice(6)) - 1}`);
  };

  const views: [ViewName, string][] = [
    ["front", "Front"],
    ["back", "Back"],
    ["left", "Left"],
    ["right", "Right"],
    ["top", "Top"],
    ["bottom", "Bottom"],
  ];

  const backdrop = BACKDROPS.find((b) => b.id === bg);
  const bgStyle: React.CSSProperties | undefined =
    bg === "studio" ? undefined : photoUrl ? { backgroundImage: `url(${photoUrl})` } : backdrop ? { backgroundImage: `url(${backdropUrl(bg)})` } : undefined;

  return (
    <div className={`preview ${bgStyle ? "has-backdrop" : ""} ${backdrop?.dark ? "dark-backdrop" : ""} ${arrange ? "arranging" : ""}`} style={bgStyle}>
      <div
        className="preview-canvas"
        ref={hostRef}
        aria-label={arrange ? "3D scene. Drag a box to move it, scroll over a box to turn it." : "3D box preview. Drag to rotate, scroll or pinch to zoom."}
        role="img"
      />
      {ready && (
        <div className="scene-bar" role="toolbar" aria-label="Scene">
          <button className={`scene-btn ${menu === "mockup" ? "on" : ""}`} onClick={() => setMenu(menu === "mockup" ? null : "mockup")} aria-expanded={menu === "mockup"} title="Download the 3D view as an image">
            ⤓ Mockup
          </button>
          {copies.length > 0 && (
            <button className={`scene-btn ${arrange ? "on" : ""}`} onClick={() => setArrange((a) => !a)} aria-pressed={arrange} title="Drag boxes to move them; scroll over a box to turn it">
              ✥ {arrange ? "Done" : "Arrange"}
            </button>
          )}
          <button className={`scene-btn ${menu === "background" ? "on" : ""}`} onClick={() => setMenu(menu === "background" ? null : "background")} aria-expanded={menu === "background"} title="Choose what the box sits on">
            <span className="bg-dot" style={bgStyle ?? { background: "linear-gradient(#bdbdbd, #e1e1e1)" }} aria-hidden /> Background
          </button>
          <button className="scene-btn" onClick={resetView} title="Reset the view (and put every box back in its row)">
            ⌂ Reset
          </button>
        </div>
      )}
      {menu === "mockup" && (
        <div className="scene-menu mockup-menu" role="menu">
          <button role="menuitem" onClick={() => downloadMockup(false)}>
            <strong>PNG with background</strong>
            <small>{photoUrl ? "Your photo" : (backdrop?.name ?? "Studio grey")} · ready to send to a client</small>
          </button>
          <button role="menuitem" onClick={() => downloadMockup(true)}>
            <strong>PNG, transparent</strong>
            <small>For slides, websites and catalogues</small>
          </button>
          <p className="hint">Saves exactly what the 3D view shows now, in high resolution.</p>
        </div>
      )}
      {menu === "background" && (
        <div className="scene-menu bg-menu" role="dialog" aria-label="Background">
          <span className="label">Surfaces</span>
          <div className="bg-grid">
            {BACKDROPS.map((b) => (
              <button key={b.id} className={`bg-tile ${bg === b.id ? "on" : ""}`} onClick={() => pickBackground(b.id)} aria-pressed={bg === b.id}>
                <span className="bg-swatch" style={{ backgroundImage: `url(${backdropUrl(b.id)})` }} />
                {b.name}
              </button>
            ))}
          </div>
          <span className="label">
            Your photos <small className="muted">kept in this browser</small>
          </span>
          <div className="bg-grid">
            {photos.map((p, i) => (
              <div key={i} className={`bg-tile photo ${bg === `photo:${i}` ? "on" : ""}`}>
                <button className="bg-pick" onClick={() => pickBackground(`photo:${i}`)} aria-pressed={bg === `photo:${i}`} aria-label={`Use photo ${i + 1}`}>
                  <span className="bg-swatch" style={{ backgroundImage: `url(${p})` }} />
                  Photo {i + 1}
                </button>
                <button className="bg-remove" onClick={() => removePhoto(i)} aria-label={`Remove photo ${i + 1}`} title="Remove">
                  ✕
                </button>
              </div>
            ))}
            {photos.length < MAX_BACKDROP_PHOTOS && (
              <button className="bg-tile add" onClick={() => photoInput.current?.click()}>
                <span className="bg-swatch">+</span>
                Upload photo
              </button>
            )}
          </div>
          <input
            ref={photoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(ev) => {
              const f = ev.target.files?.[0];
              ev.target.value = "";
              setPhotoError(null);
              if (f) void addPhoto(f);
            }}
          />
          {photoError && <p className="error-note">{photoError}</p>}
          <p className="hint">Use an empty surface or a styled scene photo. The box is drawn by the editor, so your artwork colours stay exact.</p>
        </div>
      )}
      {copies.length > 0 && (
        <div className="copy-rows">
          {arrange && <div className="arrange-hint">Drag a box to move it · scroll over a box to turn it</div>}
          {copies.map((c, i) => (
            <div key={c.id} className="copy-row" role="group" aria-label={`Box ${i + 2} pose`}>
              <span className="copy-num">{i + 2}</span>
              <div className="seg small">
                {(["closed", "open", "flat"] as Pose[]).map((p) => (
                  <button key={p} className={c.pose === p ? "on" : ""} onClick={() => setCopyPose(c.id, p)}>
                    {p === "closed" ? "Closed" : p === "open" ? "Open" : "Flat"}
                  </button>
                ))}
              </div>
              <button className="icon-btn small" onClick={() => turnCopy(c.id, -15)} title="Turn left 15°" aria-label="Turn left 15 degrees">⟲</button>
              <button className="icon-btn small" onClick={() => turnCopy(c.id, 15)} title="Turn right 15°" aria-label="Turn right 15 degrees">⟳</button>
              <select className="input compact" value={c.orient} onChange={(ev) => setCopyOrient(c.id, ev.target.value as Orient)} disabled={c.pose === "flat"} aria-label="Stand the box up, lay it on its side or flip it over">
                {ORIENTS.map(([o, label]) => (
                  <option key={o} value={o}>
                    {label}
                  </option>
                ))}
              </select>
              <button className="icon-btn small" onClick={() => removeCopy(c.id)} title="Remove this copy" aria-label={`Remove box ${i + 2}`}>✕</button>
            </div>
          ))}
        </div>
      )}
      {!ready && !failed && (
        <div className="preview-fallback" aria-live="polite">
          <span className="spinner" /> Preparing 3D preview…
        </div>
      )}
      {failed && (
        <div className="preview-fallback">
          3D preview needs WebGL, which is not available in this browser. You can still design on the dieline.
        </div>
      )}
      <div className="preview-toolbar">
        <div className="seg" role="group" aria-label="Jump to">
          <button className={openAmt < 0.01 ? "on" : ""} onClick={() => playTo(0)}>Closed</button>
          {props.dieline.hasOpenState && (
            <button className={Math.abs(openAmt - lidEnd) < 0.01 ? "on" : ""} onClick={() => playTo(lidEnd)}>Lid open</button>
          )}
          <button className={openAmt > 0.99 ? "on" : ""} onClick={() => playTo(1)}>Flat</button>
        </div>
        <div className="preview-tools">
          <button className="icon-btn" onClick={() => zoomBy(1 / 1.25)} title="Zoom in" aria-label="Zoom in 3D view">+</button>
          <button className="icon-btn" onClick={() => zoomBy(1.25)} title="Zoom out" aria-label="Zoom out 3D view">−</button>
          <button className={`icon-btn ${spin ? "on" : ""}`} onClick={() => setSpin((s) => !s)} title="Auto-rotate 360°" aria-pressed={spin}>
            ⟳
          </button>
        </div>
      </div>
      <div className="preview-views" role="group" aria-label="Camera views">
        {views.map(([v, label]) => (
          <button key={v} onClick={() => goTo(v)}>
            {label}
          </button>
        ))}
        <button onClick={() => goTo("hero")}>3/4</button>
      </div>
      <div className="fold-bar">
        <button className="fold-play" onClick={toggle} aria-label={playing ? "Pause" : openAmt > 0.5 ? "Close box" : "Open box"}>
          <span aria-hidden>{playing ? "❚❚" : openAmt > 0.5 ? "◀" : "▶"}</span>
          {playing ? "Pause" : openAmt > 0.5 ? "Close" : "Open"}
        </button>
        <label className="fold-slider">
          <span className="sr-only">Open amount</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(openAmt * 1000)}
            onChange={(ev) => scrub(Number(ev.target.value) / 1000)}
            style={{ ["--fill" as string]: `${openAmt * 100}%` }}
          />
        </label>
        <span className="fold-stage">{stage}</span>
      </div>
    </div>
  );
});
