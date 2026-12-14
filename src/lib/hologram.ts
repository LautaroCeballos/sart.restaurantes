import * as THREE from 'three';
import type { FoodShape } from './types';

/**
 * Visor holográfico procedural.
 *
 * No necesita archivos de modelo: construye el plato con primitivas y le aplica
 * un shader de holograma (fresnel + scanlines + partículas). Cuando tengas los
 * GLB reales, reemplazá `buildDish()` por un GLTFLoader y mantené el shader y
 * los controles: el look visual queda igual.
 */

const vertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vWorld;

  void main() {
    vec3 p = position + normal * sin(position.y * 6.0 + uTime * 1.6) * 0.006;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;

    vNormal = normalize(normalMatrix * normal);
    vec4 mv = viewMatrix * world;
    vView = -mv.xyz;

    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;

  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vWorld;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vView);

    float fresnel = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 2.0);
    float bands = smoothstep(0.55, 1.0, sin((vWorld.y - uTime * 0.22) * 52.0) * 0.5 + 0.5);
    float pulse = 0.88 + 0.12 * sin(uTime * 2.1);

    vec3 color = uColor * (0.22 + 1.35 * fresnel) * pulse;
    color += uColor * bands * 0.20;
    color += vec3(0.55, 1.0, 0.96) * pow(fresnel, 4.0) * 0.55;

    float alpha = (0.10 + 0.80 * fresnel + 0.05 * bands) * uOpacity;
    gl_FragColor = vec4(color, alpha);
  }
`;

type Material = THREE.ShaderMaterial;

interface Hologram {
  group: THREE.Group;
  materials: Material[];
}

function hologramMaterial(color: string, opacity = 1): Material {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): void {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  parent.add(mesh);
}

function buildPlate(group: THREE.Group, main: Material, soft: Material): void {
  addMesh(
    group,
    new THREE.TorusGeometry(1.32, 0.045, 12, 120),
    soft,
    [0, -0.58, 0],
    [Math.PI / 2, 0, 0],
  );
  addMesh(
    group,
    new THREE.CircleGeometry(1.3, 96),
    soft,
    [0, -0.585, 0],
    [-Math.PI / 2, 0, 0],
  );
  addMesh(
    group,
    new THREE.TorusGeometry(0.98, 0.008, 8, 96),
    main,
    [0, -0.56, 0],
    [Math.PI / 2, 0, 0],
  );
}

function buildFood(shape: FoodShape, group: THREE.Group, main: Material, soft: Material): void {
  switch (shape) {
    case 'steak': {
      addMesh(
        group,
        new THREE.IcosahedronGeometry(0.85, 6),
        main,
        [0, 0.02, 0],
        [0, 0.3, 0],
        [1.2, 0.34, 0.82],
      );
      addMesh(
        group,
        new THREE.IcosahedronGeometry(0.4, 4),
        soft,
        [0.62, -0.12, 0.5],
        [0, 0, 0],
        [1, 0.45, 1],
      );
      break;
    }
    case 'bowl': {
      const points: THREE.Vector2[] = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.52, 0),
        new THREE.Vector2(0.62, 0.14),
        new THREE.Vector2(0.9, 0.4),
        new THREE.Vector2(1.0, 0.48),
      ];
      addMesh(group, new THREE.LatheGeometry(points, 64), main, [0, -0.32, 0]);
      addMesh(
        group,
        new THREE.CircleGeometry(0.86, 64),
        soft,
        [0, 0.12, 0],
        [-Math.PI / 2, 0, 0],
      );
      addMesh(group, new THREE.IcosahedronGeometry(0.2, 3), soft, [-0.3, 0.18, 0.15]);
      addMesh(group, new THREE.IcosahedronGeometry(0.15, 3), soft, [0.25, 0.2, -0.1]);
      addMesh(group, new THREE.IcosahedronGeometry(0.12, 3), soft, [0.05, 0.2, 0.38]);
      break;
    }
    case 'sushi': {
      for (let index = 0; index < 3; index += 1) {
        const angle = (index - 1) * 0.34;
        const x = Math.sin(angle) * 0.75;
        const z = -Math.cos(angle) * 0.18 + 0.1;
        addMesh(
          group,
          new THREE.CapsuleGeometry(0.15, 0.42, 4, 14),
          soft,
          [x, -0.08, z],
          [0, angle, Math.PI / 2],
          [1, 1, 0.9],
        );
        addMesh(
          group,
          new THREE.IcosahedronGeometry(0.24, 4),
          main,
          [x, 0.1, z],
          [0, angle, 0],
          [1.3, 0.3, 0.72],
        );
      }
      addMesh(
        group,
        new THREE.CylinderGeometry(0.2, 0.2, 0.26, 24),
        main,
        [0, -0.22, 0.62],
        [0, 0, 0],
      );
      break;
    }
    case 'dessert': {
      addMesh(
        group,
        new THREE.IcosahedronGeometry(0.3, 4),
        main,
        [-0.28, -0.1, 0.18],
        [0, 0.4, 0],
        [1, 0.92, 1],
      );
      addMesh(
        group,
        new THREE.IcosahedronGeometry(0.3, 4),
        main,
        [0.3, -0.1, -0.05],
        [0, 1.1, 0],
        [1, 0.92, 1],
      );
      addMesh(
        group,
        new THREE.IcosahedronGeometry(0.24, 4),
        main,
        [0.02, 0.02, 0.34],
        [0, 2, 0],
        [1, 0.92, 1],
      );
      addMesh(
        group,
        new THREE.TorusGeometry(0.95, 0.01, 6, 80),
        soft,
        [0, -0.32, 0],
        [Math.PI / 2, 0, 0],
      );
      break;
    }
    case 'drink': {
      addMesh(
        group,
        new THREE.CylinderGeometry(0.44, 0.36, 1.15, 40, 1, true),
        main,
        [0, 0.05, 0],
      );
      addMesh(
        group,
        new THREE.CylinderGeometry(0.4, 0.34, 0.52, 36),
        soft,
        [0, -0.27, 0],
      );
      addMesh(
        group,
        new THREE.TorusGeometry(0.2, 0.055, 10, 28),
        main,
        [0.26, 0.66, 0.05],
        [Math.PI / 2.6, 0.4, 0],
      );
      break;
    }
    case 'plate':
    default: {
      const positions: Array<[number, number, number]> = [
        [0, 0.0, 0],
        [0.48, -0.08, 0.1],
        [-0.46, -0.08, 0.14],
        [0.18, -0.06, -0.42],
        [-0.2, -0.06, -0.4],
        [0.42, -0.1, -0.34],
      ];
      for (const [x, y, z] of positions) {
        addMesh(
          group,
          new THREE.IcosahedronGeometry(0.21, 4),
          Math.abs(x) < 0.01 ? main : soft,
          [x, y, z],
          [0.3, x * 2, 0.2],
          [1, 0.94, 1],
        );
      }
      break;
    }
  }
}

function buildDish(shape: FoodShape, color: string): Hologram {
  const group = new THREE.Group();
  const materials: Material[] = [];

  const main = hologramMaterial(color, 1);
  const soft = hologramMaterial(color, 0.55);
  materials.push(main, soft);

  buildPlate(group, main, soft);
  buildFood(shape, group, main, soft);
  group.position.y = -0.05;

  return { group, materials };
}

function buildParticles(color: string): { points: THREE.Points; material: THREE.PointsMaterial } {
  const count = 90;
  const positions = new Float32Array(count * 3);

  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.5 + Math.random() * 1.2;
    positions[index * 3] = Math.cos(angle) * radius;
    positions[index * 3 + 1] = -0.6 + Math.random() * 2.0;
    positions[index * 3 + 2] = Math.sin(angle) * radius;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: new THREE.Color(color),
    size: 0.028,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  return { points: new THREE.Points(geometry, material), material };
}

export function mountHologram(container: HTMLElement): () => void {
  const canvas = container.querySelector('canvas');
  if (!(canvas instanceof HTMLCanvasElement)) return () => {};

  const color = container.dataset.color || '#6ee7d7';
  const shape = (container.dataset.shape as FoodShape) || 'plate';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    });
  } catch {
    container.classList.add('is-fallback');
    container.dataset.holo = 'fallback';
    return () => {};
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearAlpha(0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.75, 5.2);
  camera.lookAt(0, 0.0, 0);

  const dish = buildDish(shape, color);
  scene.add(dish.group);

  const particles = buildParticles(color);
  scene.add(particles.points);

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.006, 6, 120), ringMaterial);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);

  let targetRotation = 0;
  let targetTilt = 0.08;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let idleTimer = 0;
  let autoRotate = !reducedMotion;

  const resize = (): void => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const onPointerDown = (event: PointerEvent): void => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    idleTimer = 0;
    container.classList.add('is-dragging');
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging) return;
    const deltaX = event.clientX - lastX;
    const deltaY = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    targetRotation += deltaX * 0.009;
    targetTilt = Math.max(-0.35, Math.min(0.45, targetTilt + deltaY * 0.004));
  };

  const onPointerUp = (): void => {
    dragging = false;
    idleTimer = Date.now();
    container.classList.remove('is-dragging');
  };

  container.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  let visible = true;
  const visibilityObserver = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
    },
    { threshold: 0.05 },
  );
  visibilityObserver.observe(container);

  const clock = { previous: performance.now() };
  let frame = 0;
  let elapsed = 0;

  const tick = (): void => {
    frame = requestAnimationFrame(tick);
    if (!visible) return;

    const now = performance.now();
    const delta = Math.min((now - clock.previous) / 1000, 0.05);
    clock.previous = now;
    elapsed += delta;

    if (autoRotate && !dragging && Date.now() - idleTimer > 2400) {
      targetRotation += delta * 0.28;
    }

    dish.group.rotation.y += (targetRotation - dish.group.rotation.y) * 0.08;
    dish.group.rotation.x += (targetTilt - dish.group.rotation.x) * 0.08;

    for (const material of dish.materials) {
      material.uniforms.uTime!.value = elapsed;
    }

    if (!reducedMotion) {
      const position = particles.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let index = 0; index < position.count; index += 1) {
        const y = position.getY(index) + delta * 0.12;
        position.setY(index, y > 1.5 ? -0.6 : y);
      }
      position.needsUpdate = true;
      particles.points.rotation.y += delta * 0.03;
    }

    const ringPhase = (elapsed * 0.35) % 1.6;
    ring.position.y = -0.55 + ringPhase;
    ringMaterial.opacity = 0.22 * (1 - ringPhase / 1.6);

    renderer.render(scene, camera);
    if (!container.dataset.holo) container.dataset.holo = 'ready';
  };

  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    visibilityObserver.disconnect();
    container.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    dish.group.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    for (const material of dish.materials) material.dispose();
    particles.points.geometry.dispose();
    particles.material.dispose();
    ring.geometry.dispose();
    ringMaterial.dispose();
    renderer.dispose();
  };
}

export function initHolograms(): void {
  document.querySelectorAll<HTMLElement>('[data-hologram]').forEach((element) => {
    mountHologram(element);
  });
}
