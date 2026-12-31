import { plugSize } from './plugSize';
import {
  Box3, CanvasTexture, DirectionalLight, DoubleSide, HemisphereLight, ImageLoader, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import optionalMark from './optional.svg?inline';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const finishes: Record<string, number> = {
  white: 0xd5d3ce, black: 0x444954, blue: 0x266eaf, gray: 0x888f99, red: 0xc4202f,
};

// The question mark is ink on the same recessed, unlit face as the fill.
function optionalInk(mark: HTMLImageElement) {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 128;
  const context = paper.getContext('2d')!;
  context.fillStyle = '#c7ffc7';
  context.fillRect(0, 0, 128, 128);
  context.drawImage(mark, 0, 0, 128, 128);
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  return new MeshBasicMaterial({ map });
}

// A step may show nine different housings or two wirings of one housing.
// Keep a single WebGL context and share its lighting and materials.
export async function createPlugRenderer(signal: AbortSignal, onLoss: () => void, notch: boolean) {
  const mark = notch ? null : await new ImageLoader().loadAsync(optionalMark);
  if (signal.aborted) return;
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true }) as WebGL2RenderingContext | null;
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.domElement.addEventListener('webglcontextlost', onLoss, { signal });
  const loader = new GLTFLoader();
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 1, 200);
  const rim = new MeshStandardMaterial({ color: 0x242a31, roughness: 0.86 });
  const empty = new MeshBasicMaterial({ color: 0xffffff });
  const ink = { '1': new MeshBasicMaterial({ color: 0x00ff00 }), '?': mark ? optionalInk(mark) : empty, '0': empty };
  const materials = new Set([rim, ...Object.values(ink)]);
  const geometries = new Set<Mesh['geometry']>();
  scene.add(camera, new HemisphereLight(0xf5f8ff, 0xc8d0dc, 1.1));
  // Broad studio lighting stays in view space as the part turns.
  for (const [x, y, z, power] of [[-4, 6, 4, 1.55], [4, 2, 3, 0.65], [1, 4, -4, 1.1]]) {
    const light = new DirectionalLight(0xffffff, power);
    light.position.set(x, y, z);
    camera.add(light, light.target);
  }

  function dispose() {
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
  }

  async function load(housing: string) {
    // Red plugs reuse the black model with their own finish.
    const model = await loader.loadAsync('/models/' + housing.replace('red', 'black') + '.glb');
    if (signal.aborted) return;
    const shell = new MeshStandardMaterial({
      // The mirror and sensor models already carry their finishes in vertex colors.
      color: finishes[housing.split('-')[1]] ?? 0xffffff, roughness: 0.78, vertexColors: true, side: DoubleSide,
    });
    materials.add(shell);
    const pins: Mesh[] = [];
    const meshes: Mesh[] = [];
    model.scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      geometries.add(node.geometry);
      // Expose the actual cavities before the driver identifies any wiring.
      if (notch && !node.name.startsWith('Housing')) {
        node.visible = false;
        return;
      }
      meshes.push(node);
      const pin = /^Pin(\d+)$/.exec(node.name);
      if (pin) pins[Number(pin[1])] = node;
      else node.material = node.name === 'Rims' ? rim : shell;
    });
    if (!notch && (pins.length !== 12 || !Array.from(pins).every(Boolean))) throw Error('Incomplete plug model');
    const size = new Box3().setFromObject(model.scene).getSize(new Vector3());
    const { width, height } = plugSize(notch, housing);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const frame = frameModel(meshes, size, camera, notch);
    function draw(surface: HTMLCanvasElement, yaw: number, pitch: number, pattern?: string) {
      frame(yaw, pitch);
      if (pattern) {
        pins.forEach((mesh, i) => { mesh.material = ink[pattern[i] as keyof typeof ink]; });
      }
      scene.add(model.scene);
      renderer.render(scene, camera);
      scene.remove(model.scene);
      present(surface);
    }
    return { width, height, draw };
  }

  function present(surface: HTMLCanvasElement) {
    // Transfer the rendered frame directly where supported, without a GPU readback.
    if ('transferToImageBitmap' in canvas) {
      const target = surface.getContext('bitmaprenderer');
      if (target) {
        target.transferFromImageBitmap(canvas.transferToImageBitmap());
        return;
      }
    }
    const ctx = surface.getContext('2d')!;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(canvas, 0, 0);
  }

  const models = new Map<string, ReturnType<typeof load>>();
  function getModel(housing: string) {
    let model = models.get(housing);
    if (!model) {
      model = load(housing);
      models.set(housing, model);
    }
    return model;
  }
  return { getModel, dispose };
}

function frameModel(meshes: Mesh[], size: Vector3, camera: PerspectiveCamera, notch: boolean) {
  let previous: { yaw: number; pitch: number } | undefined;
  function frame(yaw: number, pitch: number) {
    if (!notch && previous?.yaw === yaw && previous.pitch === pitch) return;
    const az = yaw * Math.PI / 180, el = pitch * Math.PI / 180;
    const target = new Vector3(0, 0, -Math.cos(az) * size.z / 2);
    const axis = new Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    camera.position.copy(target).addScaledVector(axis, size.x * (notch ? 6 : 2.65));
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // Fit the actual silhouette, including the latch, at every orientation.
    const point = new Vector3();
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const mesh of meshes) {
      const positions = mesh.geometry.getAttribute('position');
      const matrix = camera.matrixWorldInverse.clone().multiply(mesh.matrixWorld);
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(matrix);
        const x = point.x / -point.z, y = point.y / -point.z;
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
    }
    // Use the widest housing (19.5 mm) as the notch grid's common scale.
    // Zoom out only when a rotated silhouette would clip.
    const reference = notch ? 19.5 / (camera.aspect * camera.position.distanceTo(target)) : 0;
    const span = Math.max(reference, (right - left) / camera.aspect, top - bottom) * 1.14;
    camera.fov = 360 / Math.PI * Math.atan(span / 2);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = (left + right) / (span * camera.aspect);
    camera.projectionMatrix.elements[9] = (bottom + top) / span;
    previous = { yaw, pitch };
  }

  return frame;
}
