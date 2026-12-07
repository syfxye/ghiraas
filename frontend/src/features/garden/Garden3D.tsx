import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { AdaptiveDpr, Detailed, OrbitControls, Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { GardenModel, SymbolKind } from '@/lib/garden';
import { placeElement, renderPlan } from '@/lib/garden';
import { onActivity } from '@/lib/activity';

export interface PickInfo {
  kind: SymbolKind;
  index: number;
  perSymbol: number;
}

interface Props {
  model: GardenModel;
  hour: number;
  quality: 'full' | 'reduced';
  interactive?: boolean;
  onPick?: (p: PickInfo) => void;
  compact?: boolean;
}

const CAP: Record<SymbolKind, number> = { tree: 2500, palm: 600, house: 120, pavilion: 120, gem: 800 };
const tmp = new THREE.Object3D();
const tmpColor = new THREE.Color();

function skyFor(hour: number) {
  // sun elevation from a simple day curve (6h → 18h); night shows stars and a moon light
  const t = (hour - 6) / 12;
  const day = t >= 0 && t <= 1;
  const elev = day ? Math.sin(t * Math.PI) : -0.2;
  return {
    day,
    sun: new THREE.Vector3(Math.cos(t * Math.PI) * 100, Math.max(elev, -0.1) * 80 + 2, -60),
    light: day ? 0.5 + elev * 1.6 : 0.25,
    lightColor: day ? (elev < 0.35 ? '#ffd7a0' : '#fff6e5') : '#a8c7ff',
    fog: day ? (elev < 0.3 ? '#e9c9a2' : '#cfe7dc') : '#0b1e2a',
    ambient: day ? 0.55 : 0.28,
  };
}

/* ----------------------------- environment ----------------------------- */

function Ground() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(160, 160, 96, 96);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const c1 = new THREE.Color('#2f7d54');
    const c2 = new THREE.Color('#4f9a5f');
    const c3 = new THREE.Color('#c9b98a');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const d = Math.hypot(x, z);
      // gentle hills away from the river, rising toward distant mountains
      let y = Math.sin(x * 0.08) * 0.35 + Math.cos(z * 0.11) * 0.3;
      if (Math.abs(z) < 2.4) y -= (2.4 - Math.abs(z)) * 0.35; // river bed
      if (d > 55) y += (d - 55) * 0.25;
      pos.setY(i, y);
      const mix = THREE.MathUtils.clamp((Math.sin(x * 0.3) + Math.cos(z * 0.27)) * 0.25 + 0.5, 0, 1);
      tmpColor.copy(c1).lerp(c2, mix);
      if (Math.abs(z - 4) < 0.7) tmpColor.lerp(c3, 0.7); // stone path
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} />
    </mesh>
  );
}

const waterVertex = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    vUv = uv;
    vec3 p = position;
    float w = sin(p.x * 0.6 + uTime * 1.2) * 0.05 + sin(p.y * 2.1 + uTime * 0.8) * 0.03;
    p.z += w;
    vWave = w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const waterFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform float uRipple;
  uniform vec2 uRippleAt;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    float edge = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
    vec3 col = mix(uShallow, uDeep, edge);
    float sparkle = pow(max(0.0, sin(vUv.x * 160.0 + uTime * 2.0) * sin(vUv.y * 40.0 - uTime)), 18.0);
    col = mix(col, uSky, 0.25 + vWave * 2.0) + sparkle * 0.35;
    // ripple rings (art only — shown after recording istighfar)
    float d = distance(vUv * vec2(40.0, 3.0), uRippleAt * vec2(40.0, 3.0));
    float ring = uRipple * smoothstep(0.08, 0.0, abs(d - (1.0 - uRipple) * 3.0));
    col += ring * 0.45;
    gl_FragColor = vec4(col, 0.88);
  }
`;

function River({ ripple, skyColor }: { ripple: React.MutableRefObject<number>; skyColor: string }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#0f5b55') },
      uShallow: { value: new THREE.Color('#3fb39a') },
      uSky: { value: new THREE.Color(skyColor) },
      uRipple: { value: 0 },
      uRippleAt: { value: new THREE.Vector2(0.5, 0.5) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    uniforms.uSky.value.set(skyColor);
  }, [skyColor, uniforms]);
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    if (ripple.current > 0) {
      ripple.current = Math.max(0, ripple.current - dt * 0.45);
    }
    uniforms.uRipple.value = ripple.current;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.32, 0]}>
      <planeGeometry args={[150, 3.6, 200, 8]} />
      <shaderMaterial ref={mat} uniforms={uniforms} vertexShader={waterVertex} fragmentShader={waterFragment} transparent />
    </mesh>
  );
}

function Mountains() {
  const peaks = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const r = 66 + (i % 3) * 6;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 12 + ((i * 37) % 13), w: 10 + ((i * 17) % 8) };
      }),
    [],
  );
  return (
    <group>
      {peaks.map((p, i) => (
        <mesh key={i} position={[p.x, p.h / 2 - 1, p.z]}>
          <coneGeometry args={[p.w, p.h, 6]} />
          <meshStandardMaterial color={i % 2 ? '#6d8f86' : '#7c9a8f'} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Clouds({ enabled }: { enabled: boolean }) {
  const group = useRef<THREE.Group>(null);
  const puffs = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        x: -70 + i * 17,
        y: 22 + (i % 3) * 4,
        z: -30 + ((i * 23) % 40),
        s: 3 + (i % 4),
      })),
    [],
  );
  useFrame((_, dt) => {
    if (!enabled || !group.current) return;
    for (const c of group.current.children) {
      c.position.x += dt * 1.2;
      if (c.position.x > 80) c.position.x = -80;
    }
  });
  return (
    <group ref={group}>
      {puffs.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[k * p.s * 0.9 - p.s, Math.sin(k) * 0.6, 0]} scale={p.s * (k === 1 ? 1.3 : 1)}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color="#ffffff" transparent opacity={0.75} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Flowers() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const n = 420;
  useLayoutEffect(() => {
    const m = ref.current!;
    const palette = ['#f8f5ea', '#d4b477', '#e8a3b7', '#a8dcc1', '#f2d06b'];
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const r = 6 + Math.sqrt(i) * 2.2;
      let z = Math.sin(a) * r;
      if (Math.abs(z) < 2.6) z += z < 0 ? -2.8 : 2.8;
      tmp.position.set(Math.cos(a) * r * 1.2, 0.12, z);
      tmp.scale.setScalar(0.12 + (i % 5) * 0.02);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
      m.setColorAt(i, tmpColor.set(palette[i % palette.length]));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]}>
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={0.6} />
    </instancedMesh>
  );
}

function PathStones() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const n = 90;
  useLayoutEffect(() => {
    const m = ref.current!;
    for (let i = 0; i < n; i++) {
      tmp.position.set(-45 + i, 0.05, 4 + Math.sin(i * 1.7) * 0.15);
      tmp.rotation.set(0, i * 0.7, 0);
      tmp.scale.set(0.42, 0.06, 0.32);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]} receiveShadow>
      <cylinderGeometry args={[1, 1, 1, 7]} />
      <meshStandardMaterial color="#d8cfb4" roughness={0.9} />
    </instancedMesh>
  );
}

/* ----------------------------- symbols ----------------------------- */

function useGrowth(count: number) {
  // newly added instances grow from 0 → 1 over ~1.4 s
  const prev = useRef(count);
  const born = useRef<Map<number, number>>(new Map());
  useEffect(() => {
    const now = performance.now();
    for (let i = prev.current; i < count; i++) born.current.set(i, now);
    prev.current = count;
  }, [count]);
  return born;
}

function Instanced({
  kind,
  count,
  geometry,
  material,
  baseScale,
  yOffset = 0,
  onPick,
  lowDetail,
  colorFn,
}: {
  kind: SymbolKind;
  count: number;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  baseScale: (i: number) => THREE.Vector3;
  yOffset?: number;
  onPick?: (p: PickInfo) => void;
  lowDetail?: boolean;
  colorFn?: (i: number) => string;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const plan = renderPlan(count, CAP[kind]);
  const born = useGrowth(plan.drawn);
  const cap = Math.max(1, plan.drawn);

  const layout = (m: THREE.InstancedMesh, i: number, grow = 1) => {
    const [x, z] = placeElement(kind, i);
    const s = baseScale(i).multiplyScalar(grow);
    tmp.position.set(x, yOffset * grow, z);
    tmp.rotation.set(0, (i * 1.37) % (Math.PI * 2), 0);
    tmp.scale.copy(s);
    tmp.updateMatrix();
    m.setMatrixAt(i, tmp.matrix);
  };

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    m.count = plan.drawn;
    for (let i = 0; i < plan.drawn; i++) {
      layout(m, i, born.current.has(i) ? 0.001 : 1);
      if (colorFn) m.setColorAt(i, tmpColor.set(colorFn(i)));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.drawn, lowDetail]);

  useFrame(() => {
    const m = ref.current;
    if (!m || !born.current.size) return;
    const now = performance.now();
    for (const [i, t] of born.current) {
      const k = Math.min(1, (now - t) / 1400);
      const e = 1 - Math.pow(1 - k, 3);
      layout(m, i, Math.max(0.001, e));
      if (k >= 1) born.current.delete(i);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  if (!plan.drawn) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, cap]}
      castShadow
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.instanceId != null) onPick?.({ kind, index: e.instanceId * plan.perSymbol, perSymbol: plan.perSymbol });
      }}
    />
  );
}

function Trees({ count, onPick, low }: { count: number; onPick?: (p: PickInfo) => void; low: boolean }) {
  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.08, 0.14, 1, low ? 5 : 7).translate(0, 0.5, 0), [low]);
  const leafGeo = useMemo(() => new THREE.IcosahedronGeometry(0.62, low ? 0 : 1).translate(0, 1.35, 0), [low]);
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a5a34', roughness: 1 }), []);
  const leafMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true }), []);
  const greens = ['#27ae7a', '#2f9a62', '#3fae6b', '#1f8f64', '#5bbf7f'];
  const scale = (i: number) => new THREE.Vector3(1, 0.9 + ((i * 13) % 7) * 0.06, 1);
  return (
    <>
      <Instanced kind="tree" count={count} geometry={trunkGeo} material={trunkMat} baseScale={scale} onPick={onPick} lowDetail={low} />
      <Instanced kind="tree" count={count} geometry={leafGeo} material={leafMat} baseScale={scale} onPick={onPick} lowDetail={low} colorFn={(i) => greens[i % greens.length]} />
    </>
  );
}

function Palms({ count, onPick, low }: { count: number; onPick?: (p: PickInfo) => void; low: boolean }) {
  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.09, 0.16, 2.6, low ? 5 : 8).translate(0, 1.3, 0), [low]);
  const frondGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const n = low ? 5 : 8;
    for (let k = 0; k < n; k++) {
      const g = new THREE.ConeGeometry(0.18, 1.5, 4);
      g.rotateZ(Math.PI / 2.4);
      g.translate(0.7, 2.55, 0);
      g.rotateY((k / n) * Math.PI * 2);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }, [low]);
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9a7a4a', roughness: 1 }), []);
  const frondMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f9a62', roughness: 0.8, flatShading: true }), []);
  const scale = (i: number) => new THREE.Vector3(1, 0.95 + (i % 5) * 0.05, 1);
  return (
    <>
      <Instanced kind="palm" count={count} geometry={trunkGeo} material={trunkMat} baseScale={scale} onPick={onPick} lowDetail={low} />
      <Instanced kind="palm" count={count} geometry={frondGeo} material={frondMat} baseScale={scale} onPick={onPick} lowDetail={low} />
    </>
  );
}

function Gems({ count, onPick }: { count: number; onPick?: (p: PickInfo) => void }) {
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.16, 0).translate(0, 0.3, 0), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a8dcc1', emissive: '#d4b477', emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.2 }), []);
  return <Instanced kind="gem" count={count} geometry={geo} material={mat} baseScale={() => new THREE.Vector3(1, 1.4, 1)} onPick={onPick} />;
}

/** Ikhlas houses & rawatib pavilions — few in number, so each gets LOD via <Detailed>. */
function Building({ kind, index, onPick }: { kind: 'house' | 'pavilion'; index: number; onPick?: (p: PickInfo) => void }) {
  const [x, z] = placeElement(kind, index);
  const grow = useRef(0);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current || grow.current >= 1) return;
    grow.current = Math.min(1, grow.current + dt * 0.6);
    const e = 1 - Math.pow(1 - grow.current, 3);
    g.current.scale.set(1, e, 1);
  });
  const wall = kind === 'house' ? '#f8f5ea' : '#efe6cf';
  const dome = kind === 'house' ? '#27ae7a' : '#d4b477';
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onPick?.({ kind, index, perSymbol: 1 });
  };
  return (
    <group ref={g} position={[x, 0, z]} rotation={[0, -Math.atan2(z, x) - Math.PI / 2, 0]} onClick={pick}>
      <Detailed distances={[0, 35]}>
        <group>
          <mesh position={[0, 0.9, 0]} castShadow>
            <boxGeometry args={[2.2, 1.8, 2.2]} />
            <meshStandardMaterial color={wall} roughness={0.8} />
          </mesh>
          <mesh position={[0, 2.05, 0]} castShadow>
            <sphereGeometry args={[0.95, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={dome} roughness={0.45} metalness={0.15} />
          </mesh>
          <mesh position={[0, 3.1, 0]}>
            <coneGeometry args={[0.08, 0.35, 6]} />
            <meshStandardMaterial color="#d4b477" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.6, 1.11]}>
            <planeGeometry args={[0.6, 1.1]} />
            <meshStandardMaterial color="#103d32" />
          </mesh>
          {kind === 'pavilion' &&
            [-1, 1].map((s) => (
              <mesh key={s} position={[s * 1.25, 1.5, 1.25]}>
                <cylinderGeometry args={[0.1, 0.12, 3, 8]} />
                <meshStandardMaterial color="#d4b477" />
              </mesh>
            ))}
        </group>
        <mesh position={[0, 1.2, 0]}>
          <boxGeometry args={[2.2, 2.4, 2.2]} />
          <meshStandardMaterial color={wall} />
        </mesh>
      </Detailed>
    </group>
  );
}

function Buildings({ kind, count, onPick }: { kind: 'house' | 'pavilion'; count: number; onPick?: (p: PickInfo) => void }) {
  const plan = renderPlan(count, CAP[kind]);
  return (
    <>
      {Array.from({ length: plan.drawn }, (_, i) => (
        <Building key={i} kind={kind} index={i} onPick={onPick ? (p) => onPick({ ...p, index: i * plan.perSymbol, perSymbol: plan.perSymbol }) : undefined} />
      ))}
    </>
  );
}

/* ----------------------------- effects ----------------------------- */

function Rain({ active }: { active: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Points>(null);
  const n = 600;
  const positions = useMemo(() => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = (Math.random() - 0.5) * 40;
      a[i * 3 + 1] = Math.random() * 18;
      a[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    return a;
  }, []);
  useFrame((_, dt) => {
    const p = ref.current;
    if (!p) return;
    const mat = p.material as THREE.PointsMaterial;
    mat.opacity = Math.min(0.7, active.current);
    if (active.current <= 0) return;
    const arr = p.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < n; i++) {
      arr[i * 3 + 1] -= dt * 14;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 18;
    }
    p.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#cfe9ff" size={0.08} transparent opacity={0} depthWrite={false} />
    </points>
  );
}

function QuranLight({ active }: { active: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Points>(null);
  const n = 160;
  const positions = useMemo(() => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = (Math.random() - 0.5) * 30;
      a[i * 3 + 1] = Math.random() * 6;
      a[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    return a;
  }, []);
  useFrame((_, dt) => {
    const p = ref.current;
    if (!p) return;
    active.current = Math.max(0, active.current - dt * 0.15);
    (p.material as THREE.PointsMaterial).opacity = Math.min(0.9, active.current);
    const arr = p.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < n; i++) {
      arr[i * 3 + 1] += dt * 0.6;
      if (arr[i * 3 + 1] > 9) arr[i * 3 + 1] = 0;
    }
    p.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#f8e7b8" size={0.18} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

function WalkControls({ enabled }: { enabled: boolean }) {
  const keys = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [enabled]);
  useFrame(({ camera, controls }, dt) => {
    if (!enabled || !keys.current.size) return;
    const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    dir.y = 0;
    dir.normalize();
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    const v = new THREE.Vector3();
    const k = keys.current;
    if (k.has('w') || k.has('arrowup')) v.add(dir);
    if (k.has('s') || k.has('arrowdown')) v.sub(dir);
    if (k.has('a') || k.has('arrowleft')) v.sub(side);
    if (k.has('d') || k.has('arrowright')) v.add(side);
    v.multiplyScalar(dt * 12);
    camera.position.add(v);
    c?.target.add(v);
    c?.update();
  });
  return null;
}

/* ----------------------------- scene ----------------------------- */

export default function Garden3D({ model, hour, quality, interactive = true, onPick, compact }: Props) {
  const sky = skyFor(hour);
  const ripple = useRef(0);
  const rain = useRef(0);
  const light = useRef(0);
  const [low] = useState(() => quality === 'reduced' || model.layers.tree.count > 1500);
  const fx = quality === 'full';

  useEffect(
    () =>
      onActivity((log) => {
        if (['astaghfirullah', 'astaghfirullah_watub', 'istighfar_hayy', 'rabbighfir_li', 'sayyid_istighfar'].includes(log.itemId)) {
          ripple.current = 1;
          rain.current = 1;
        }
        if (log.type === 'quran') light.current = 1.2;
      }),
    [],
  );
  useEffect(() => {
    // a soft greeting when the garden opens and today has istighfar / Quran recorded
    if (model.istighfarToday > 0) ripple.current = 0.8;
    if (model.quranLettersToday > 0) light.current = 0.9;
  }, [model.istighfarToday, model.quranLettersToday]);

  return (
    <Canvas
      shadows={fx}
      dpr={[1, fx ? 1.75 : 1.25]}
      camera={{ position: compact ? [0, 14, 30] : [0, 18, 38], fov: 45 }}
      gl={{ antialias: fx, powerPreference: 'high-performance' }}
      aria-label="مشهد الحديقة الرمزية"
    >
      <AdaptiveDpr pixelated />
      <color attach="background" args={[sky.fog]} />
      <fog attach="fog" args={[sky.fog, 50, 120]} />
      {sky.day ? <Sky sunPosition={sky.sun} turbidity={6} rayleigh={1.2} mieCoefficient={0.006} /> : <Stars radius={90} depth={40} count={fx ? 3000 : 1200} factor={3} fade speed={0.4} />}
      <ambientLight intensity={sky.ambient} />
      <hemisphereLight args={[sky.day ? '#fff7e0' : '#7090c0', '#2f5a3a', 0.45]} />
      <directionalLight position={sky.day ? [sky.sun.x * 0.3, Math.max(8, sky.sun.y * 0.4), -20] : [-20, 30, -10]} intensity={sky.light} color={sky.lightColor} castShadow={fx} shadow-mapSize={[1024, 1024]} shadow-camera-left={-40} shadow-camera-right={40} shadow-camera-top={40} shadow-camera-bottom={-40} />
      {!sky.day && (
        <mesh position={[-40, 45, -70]}>
          <sphereGeometry args={[3, 24, 16]} />
          <meshBasicMaterial color="#f8f5ea" />
        </mesh>
      )}
      <Ground />
      <River ripple={ripple} skyColor={sky.fog} />
      <Mountains />
      <PathStones />
      <Flowers />
      <Clouds enabled={fx} />
      <Trees count={model.layers.tree.count} onPick={onPick} low={low} />
      <Palms count={model.layers.palm.count} onPick={onPick} low={low} />
      <Gems count={model.layers.gem.count} onPick={onPick} />
      <Buildings kind="house" count={model.layers.house.count} onPick={onPick} />
      <Buildings kind="pavilion" count={model.layers.pavilion.count} onPick={onPick} />
      {fx && <Rain active={rain} />}
      {fx && <QuranLight active={light} />}
      <RainDecay rain={rain} />
      <OrbitControls
        makeDefault
        enabled={interactive}
        enablePan={interactive}
        enableZoom={interactive}
        autoRotate={!interactive && fx}
        autoRotateSpeed={0.35}
        maxPolarAngle={Math.PI / 2.15}
        minDistance={6}
        maxDistance={90}
      />
      <WalkControls enabled={interactive} />
    </Canvas>
  );
}

function RainDecay({ rain }: { rain: React.MutableRefObject<number> }) {
  useFrame((_, dt) => {
    if (rain.current > 0) rain.current = Math.max(0, rain.current - dt * 0.25);
  });
  return null;
}

/** minimal geometry merge (position/normal/uv) to avoid pulling three/examples into the bundle */
function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = nonIndexed.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of nonIndexed) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
