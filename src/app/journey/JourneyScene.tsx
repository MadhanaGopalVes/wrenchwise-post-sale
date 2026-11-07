"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Clone, Line, Sparkles, Stars, useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { journeyStages, type JourneyStageIndex } from "@/lib/journey-playground";
import { animationForCharacter, journeyCharacterManifest, type JourneyCharacter, type JourneyCharacterState } from "@/lib/journey-characters";
import type { JourneyDialogue } from "@/lib/journey-dialogue";

type Vec3 = [number, number, number];

const stops: Vec3[] = [
  [-6.25, 0.1, 0.95],
  [-4.15, 0.1, -0.72],
  [-2.05, 0.1, 0.4],
  [0, 0.1, -0.62],
  [2.05, 0.1, 0.34],
  [4.15, 0.1, -0.68],
  [6.25, 0.1, 0.92],
];

const stageColours = ["#5fe7a0", "#53d6a4", "#ffc65a", "#7aa7ff", "#c0a4ff", "#61d8f4", "#74e8af"] as const;
const treePositions: Vec3[] = [
  [-7.65, 0, -1.6], [-7.1, 0, 2.35], [-5.55, 0, -2.55], [-5.05, 0, 2.8],
  [-3.1, 0, -2.68], [-2.55, 0, 2.55], [-.55, 0, 2.8], [.9, 0, -2.78],
  [2.65, 0, -2.58], [3.3, 0, 2.7], [5.45, 0, -2.65], [6.05, 0, 2.4], [7.6, 0, -1.5],
];
const rockPositions: Vec3[] = [[-6.9, 0, -3.3], [-4.1, 0, -3.1], [-1.4, 0, -3.45], [1.7, 0, -3.25], [4.2, 0, -3.35], [6.7, 0, -3.1], [-7.45, 0, .25], [7.45, 0, .15]];

const STATION_ROOF_CENTER = 1.18;

for (const model of ["/journey-assets/learner.glb", "/journey-assets/guide.glb", "/journey-assets/bridge.glb", "/journey-assets/rock.glb"]) {
  useGLTF.preload(model);
}

export default function JourneyScene({ stage, travelling, dialogue, wiseSpeaking, onArrival }: { stage: JourneyStageIndex; travelling: boolean; dialogue: JourneyDialogue; wiseSpeaking: boolean; onArrival: () => void }) {
  return <div className="journeyCanvas" aria-label="Animated three-dimensional learner journey training world">
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 10.4, 17.2], fov: 34 }} gl={{ antialias: true, powerPreference: "high-performance" }} fallback={<div className="journeySceneFallback">3D training world is unavailable. The written guide remains available below.</div>}>
      <color attach="background" args={["#0a2042"]} />
      <fog attach="fog" args={["#0a2042", 16, 30]} />
      <CinematicCamera />
      <ambientLight intensity={1.28} />
      <hemisphereLight args={["#a5c9ff", "#123c32", 1.5]} />
      <directionalLight castShadow position={[6, 12, 7]} intensity={2.4} color="#ffe7b7" shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <pointLight position={[-8, 5, 2]} intensity={1.25} color="#6ea8ff" distance={16} />
      <Suspense fallback={<WorldLoader />}>
        <TrainingWorld stage={stage} travelling={travelling} dialogue={dialogue} wiseSpeaking={wiseSpeaking} onArrival={onArrival} />
      </Suspense>
    </Canvas>
  </div>;
}

function CinematicCamera() {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.lookAt(0, 0.55, -0.15);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

function WorldLoader() {
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[8.8, 64]} />
      <meshStandardMaterial color="#214f58" roughness={1} />
    </mesh>
  </group>;
}

function TrainingWorld({ stage, travelling, dialogue, wiseSpeaking, onArrival }: { stage: JourneyStageIndex; travelling: boolean; dialogue: JourneyDialogue; wiseSpeaking: boolean; onArrival: () => void }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(stops.map(([x, y, z]) => new THREE.Vector3(x, y + 0.12, z)), false, "centripetal"), []);
  return <group>
    <Stars radius={38} depth={20} count={420} factor={1.75} saturation={0} fade speed={0.18} />
    <Sparkles count={54} scale={[18, 5, 8]} size={1.5} speed={0.22} color="#d7ecff" />
    <IslandTerrain />
    <RiverAndBridge />
    <JourneyPath curve={curve} stage={stage} />
    {treePositions.map((position, index) => <SwayingTree key={`${position.join("-")}-${index}`} position={position} scale={index % 3 === 0 ? 1.27 : index % 2 === 0 ? 1.05 : 1.16} />)}
    {rockPositions.map((position, index) => <StaticModel key={`${position.join("-")}-${index}`} url="/journey-assets/rock.glb" position={position} scale={index % 2 ? 1.7 : 1.35} rotation={[0, index * 0.68, 0]} />)}
    {journeyStages.map((item, index) => <Station key={item.key} index={index} active={stage === index} done={stage > index} position={stops[index]} />)}
    <NovaCharacter curve={curve} stage={stage} travelling={travelling} state={dialogue.characterState.nova} />
    <WiseCharacter curve={curve} stage={stage} travelling={travelling} state={wiseSpeaking ? "talking" : dialogue.characterState.wise} onArrival={onArrival} />
  </group>;
}

function IslandTerrain() {
  return <group>
    <mesh receiveShadow position={[0, -.6, 0]} scale={[10.45, .82, 7.3]}>
      <sphereGeometry args={[1, 96, 48]} />
      <meshStandardMaterial color="#1f6854" roughness={.88} />
    </mesh>
    <mesh receiveShadow position={[0, -.43, 0]} scale={[9.98, .56, 6.88]}>
      <sphereGeometry args={[1, 96, 48]} />
      <meshStandardMaterial color="#4e9e61" roughness={.92} />
    </mesh>
    {[[[-4.8, .06, 2.7], [3.45, .22, 1.28]], [[3.8, .03, 2.68], [2.8, .18, 1.1]], [[-1.1, .01, 2.92], [2.6, .12, .82]]].map(([position, scale], index) => <mesh key={index} receiveShadow position={position as Vec3} scale={scale as Vec3}>
      <sphereGeometry args={[1, 48, 24]} />
      <meshStandardMaterial color={index === 1 ? "#66a961" : "#70b968"} roughness={.95} />
    </mesh>)}
  </group>;
}

function RiverAndBridge() {
  const water = useRef<THREE.Group>(null);
  const falls = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (water.current) water.current.position.x = Math.sin(t * 0.36) * 0.08;
    if (falls.current) falls.current.position.y = Math.sin(t * 1.05) * 0.05;
  });
  return <group>
    <group ref={water} position={[0, -0.05, -3.25]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18.5, 2.35, 1, 1]} />
        <meshStandardMaterial color="#147db9" roughness={0.16} metalness={0.52} emissive="#073f74" emissiveIntensity={0.42} />
      </mesh>
      {[-7.2, -4.8, -2.3, 0.3, 2.8, 5.3, 7.7].map((x, index) => <WaterRipple key={x} x={x} phase={index} />)}
    </group>
    <StaticModel url="/journey-assets/bridge.glb" position={[0, 0.12, -3.25]} scale={[3.15, 1.35, 1.7]} rotation={[0, Math.PI / 2, 0]} />
    <group ref={falls} position={[0, 1.28, -5.28]}>
      {[-0.72, -0.36, 0, .36, .72].map((x, index) => <mesh key={x} position={[x, 0, index % 2 ? 0.02 : 0]}>
        <planeGeometry args={[.2, 2.25]} />
        <meshStandardMaterial color="#a9e9ff" emissive="#38c4ec" emissiveIntensity={0.75} transparent opacity={0.63} />
      </mesh>)}
    </group>
  </group>;
}

function WaterRipple({ x, phase }: { x: number; phase: number }) {
  const ripple = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ripple.current) return;
    const flow = (state.clock.elapsedTime * 0.55 + phase * 1.7) % 2.35;
    ripple.current.position.z = -1.15 + flow;
    ripple.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.8 + phase) * 0.1;
  });
  return <mesh ref={ripple} position={[x, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[1.34, .055]} />
    <meshBasicMaterial color="#c9f5ff" transparent opacity={0.55} />
  </mesh>;
}

function JourneyPath({ curve, stage }: { curve: THREE.Curve<THREE.Vector3>; stage: JourneyStageIndex }) {
  const points = curve.getPoints(140);
  const completeAt = Math.max(2, Math.floor((stage / (journeyStages.length - 1)) * points.length));
  const pathTube = useMemo(() => new THREE.TubeGeometry(curve, 150, .17, 10, false), [curve]);
  return <group>
    <mesh geometry={pathTube} position={[0, -.01, 0]} receiveShadow><meshStandardMaterial color="#e9d9aa" roughness={.74} /></mesh>
    <Line points={points.slice(0, completeAt).map((point) => new THREE.Vector3(point.x, .18, point.z))} color="#7ff0ad" lineWidth={4} />
    {points.filter((_, index) => index % 28 === 0).map((point, index) => <GuidanceMarker key={index} position={[point.x, .22, point.z]} complete={index * 28 <= completeAt} />)}
  </group>;
}

function GuidanceMarker({ position, complete }: { position: Vec3; complete: boolean }) {
  const marker = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!marker.current) return;
    marker.current.position.y = .23 + Math.sin(state.clock.elapsedTime * 2.2 + position[0]) * .035;
    marker.current.rotation.y = state.clock.elapsedTime * .7;
  });
  return <mesh ref={marker} position={position} rotation={[-Math.PI / 2, 0, 0]}>
    <torusGeometry args={[.105, .026, 8, 22]} />
    <meshBasicMaterial color={complete ? "#77efad" : "#ffd072"} transparent opacity={.9} />
  </mesh>;
}

function Station({ index, active, done, position }: { index: number; active: boolean; done: boolean; position: Vec3 }) {
  const halo = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  useFrame((state) => {
    const pulse = .92 + Math.sin(state.clock.elapsedTime * 2.2 + index) * 0.08;
    if (halo.current) {
      halo.current.scale.setScalar(active ? pulse : done ? .9 : .76);
      halo.current.rotation.z = state.clock.elapsedTime * (active ? .3 : .1);
    }
    if (light.current) light.current.intensity = active ? 3.8 + Math.sin(state.clock.elapsedTime * 2.8) * .4 : done ? 1.7 : .62;
  });
  const colour = stageColours[index];
  return <group position={position}>
    <mesh ref={halo} rotation={[-Math.PI / 2, 0, 0]} position={[0, .028, 0]}>
      <torusGeometry args={[1.08, active ? .075 : .045, 10, 48]} />
      <meshBasicMaterial color={active ? "#ffca59" : done ? "#5fe7a0" : "#7897c9"} transparent opacity={active ? .95 : done ? .8 : .42} />
    </mesh>
    <DestinationStation colour={colour} index={index} />
    <pointLight ref={light} position={[0, 1.85, .45]} distance={4.4} color={active ? "#ffd16a" : colour} />
    {active && <mesh position={[0, 1.88, 0]}>
      <sphereGeometry args={[.12, 18, 12]} />
      <meshBasicMaterial color="#fff1b9" />
    </mesh>}
  </group>;
}

function DestinationStation({ colour, index }: { colour: string; index: number }) {
  const roof = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (roof.current) roof.current.position.y = STATION_ROOF_CENTER + Math.sin(state.clock.elapsedTime * 1.4 + index) * .025;
  });
  return <group>
    <mesh castShadow receiveShadow position={[0, .13, 0]}><cylinderGeometry args={[.72, .88, .25, 40]} /><meshStandardMaterial color="#d5e4d0" roughness={.68} /></mesh>
    <mesh castShadow receiveShadow position={[0, .53, 0]}><cylinderGeometry args={[.56, .63, .63, 40]} /><meshStandardMaterial color="#f4f0e6" roughness={.53} /></mesh>
    <mesh castShadow receiveShadow position={[0, .58, .59]} scale={[.34, .39, .07]}><sphereGeometry args={[1, 24, 16]} /><meshStandardMaterial color="#80cffa" emissive="#2f9ad4" emissiveIntensity={.42} metalness={.25} roughness={.2} /></mesh>
    <mesh castShadow position={[0, .3, .615]}><boxGeometry args={[.3, .42, .08]} /><meshStandardMaterial color="#354f79" roughness={.42} /></mesh>
    <group ref={roof} position={[0, STATION_ROOF_CENTER, 0]}>
      <mesh castShadow receiveShadow scale={[.72, .27, .72]}><sphereGeometry args={[1, 40, 24]} /><meshStandardMaterial color={colour} metalness={.22} roughness={.3} /></mesh>
      <mesh position={[0, .08, 0]}><sphereGeometry args={[.16, 20, 14]} /><meshStandardMaterial color="#fff3b3" emissive="#ffca52" emissiveIntensity={.8} /></mesh>
    </group>
  </group>;
}

function SwayingTree({ position, scale }: { position: Vec3; scale: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (group.current) group.current.rotation.z = Math.sin(state.clock.elapsedTime * .45 + position[0] * .7) * .026;
  });
  return <group ref={group} position={position} scale={scale}>
    <mesh castShadow receiveShadow position={[0, .5, 0]}><cylinderGeometry args={[.12, .16, 1, 14]} /><meshStandardMaterial color="#76503a" roughness={.86} /></mesh>
    <mesh castShadow receiveShadow position={[-.22, 1.12, .02]} scale={[.52, .6, .48]}><sphereGeometry args={[1, 24, 16]} /><meshStandardMaterial color="#2d8060" roughness={.82} /></mesh>
    <mesh castShadow receiveShadow position={[.24, 1.2, -.03]} scale={[.6, .66, .54]}><sphereGeometry args={[1, 24, 16]} /><meshStandardMaterial color="#3d9a63" roughness={.8} /></mesh>
    <mesh castShadow receiveShadow position={[.02, 1.53, .02]} scale={[.5, .53, .45]}><sphereGeometry args={[1, 24, 16]} /><meshStandardMaterial color="#58ae68" roughness={.82} /></mesh>
  </group>;
}

function StaticModel({ url, position = [0, 0, 0], scale = 1, rotation = [0, 0, 0] }: { url: string; position?: Vec3; scale?: number | Vec3; rotation?: Vec3 }) {
  const { scene } = useGLTF(url);
  return <Clone object={scene} position={position} scale={scale} rotation={rotation} castShadow receiveShadow />;
}

function WiseCharacter({ curve, stage, travelling, state, onArrival }: { curve: THREE.CatmullRomCurve3; stage: JourneyStageIndex; travelling: boolean; state: JourneyCharacterState; onArrival: () => void }) {
  return <CharacterAvatar character="wise" curve={curve} stage={stage} travelling={travelling} offset={-.028} state={state} onArrival={onArrival} />;
}

function NovaCharacter({ curve, stage, travelling, state }: { curve: THREE.CatmullRomCurve3; stage: JourneyStageIndex; travelling: boolean; state: JourneyCharacterState }) {
  return <CharacterAvatar character="nova" curve={curve} stage={stage} travelling={travelling} offset={0} state={state} />;
}

function useCharacterAsset(character: JourneyCharacter) {
  const asset = journeyCharacterManifest[character];
  const [url, setUrl] = useState(asset.fallbackPath);
  useEffect(() => {
    let active = true;
    fetch("/api/journey/assets", { cache: "no-store" })
      .then((response) => response.ok ? response.json() as Promise<{ characters?: Record<string, { available?: boolean; url?: string }> }> : null)
      .then((result) => {
        const production = result?.characters?.[character];
        if (active && production?.available && production.url === asset.productionPath) setUrl(asset.productionPath);
      })
      .catch(() => { /* The bundled temporary rig remains the safe fallback. */ });
    return () => { active = false; };
  }, [asset]);
  return { asset, url, usingFallback: url === asset.fallbackPath };
}

function CharacterAvatar({ curve, stage, travelling, offset, character, state, onArrival }: { curve: THREE.CatmullRomCurve3; stage: JourneyStageIndex; travelling: boolean; offset: number; character: JourneyCharacter; state: JourneyCharacterState; onArrival?: () => void }) {
  const root = useRef<THREE.Group>(null);
  const progress = useRef(Math.max(0, stage / (journeyStages.length - 1) + offset));
  const activeAction = useRef<THREE.AnimationAction | null>(null);
  const arrived = useRef(false);
  const { asset, url, usingFallback } = useCharacterAsset(character);
  const { scene, animations } = useGLTF(url);
  const { actions } = useAnimations(animations, root);
  const modelPlacement = useMemo(() => {
    // GLB coordinate systems vary. Measure the loaded model so its feet meet the
    // terrain and its visible height stays correct beside the destination stations.
    const bounds = new THREE.Box3().setFromObject(scene);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = asset.targetHeight / Math.max(size.y, .001);
    return { scale, groundOffset: -bounds.min.y * scale };
  }, [asset.targetHeight, scene]);
  const desiredState = travelling ? "walk" : state;
  const clip = animationForCharacter(asset, desiredState, actions);

  useEffect(() => {
    const next = actions[clip] ?? Object.values(actions)[0];
    if (!next || next === activeAction.current) return;
    const previous = activeAction.current;
    next.reset().setEffectiveTimeScale(desiredState === "walk" ? 1.15 : 1).fadeIn(.24).play();
    previous?.fadeOut(.22);
    activeAction.current = next;
    return () => { next.fadeOut(.18); };
  }, [actions, clip, desiredState]);

  useFrame((state, delta) => {
    const target = THREE.MathUtils.clamp(stage / (journeyStages.length - 1) + offset, 0, .996);
    progress.current = THREE.MathUtils.damp(progress.current, target, travelling ? .62 : 3.4, delta);
    const point = curve.getPointAt(progress.current);
    const tangent = curve.getTangentAt(Math.min(.996, progress.current + .014));
    const group = root.current;
    if (!group) return;
    group.position.set(point.x, point.y, point.z + (character === "wise" ? .38 : -.25));
    group.lookAt(point.x + tangent.x, point.y, point.z + tangent.z);
    group.position.y += Math.sin(state.clock.elapsedTime * (travelling ? 7.6 : 2.3) + offset * 10) * (travelling ? .034 : .012);
    if (travelling && onArrival && Math.abs(progress.current - target) < .004) {
      if (!arrived.current) onArrival();
      arrived.current = true;
    } else if (!travelling) arrived.current = false;
  });

  return <group ref={root}>
    <group position={[0, modelPlacement.groundOffset, 0]} scale={modelPlacement.scale}>
      <primitive object={scene} rotation={[0, Math.PI, 0]} castShadow receiveShadow />
      {usingFallback && <CharacterPlaceholderStyle character={character} />}
      <CharacterMotionOverlay scene={scene} state={desiredState} moving={travelling} />
    </group>
    {character === "wise" && state === "talking" && <group position={[0, .78, 0]}>
      <pointLight color="#aee8ff" intensity={1.25} distance={2.2} />
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[.3, .025, 8, 28]} />
        <meshBasicMaterial color="#cceeff" transparent opacity={.7} />
      </mesh>
    </group>}
  </group>;
}

/** Supplements the authored clips only where the GLBs have unanimated lower-leg and foot joints. */
function CharacterMotionOverlay({ scene, state, moving }: { scene: THREE.Object3D; state: JourneyCharacterState; moving: boolean }) {
  const skeleton = useMemo(() => {
    const bones = new Map<string, { bone: THREE.Bone; rotation: THREE.Quaternion }>();
    scene.traverse((object) => {
      if (object instanceof THREE.Bone) bones.set(object.name, { bone: object, rotation: object.quaternion.clone() });
    });
    return bones;
  }, [scene]);

  useFrame((frame) => {
    const wave = Math.sin(frame.clock.elapsedTime * 7.2);
    const apply = (name: string, x = 0, y = 0, z = 0) => {
      const entry = skeleton.get(name);
      if (!entry) return;
      entry.bone.quaternion.copy(entry.rotation).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
    };

    // The authored Walk clip drives upper legs and arms. This overlay supplies
    // the lower-leg bend and alternating foot lift that its tracks omit.
    if (moving) {
      const leftLift = Math.max(0, wave);
      const rightLift = Math.max(0, -wave);
      apply("lowerLegL", -.48 * leftLift);
      apply("footL", .32 * leftLift);
      apply("lowerLegR", -.48 * rightLift);
      apply("footR", .32 * rightLift);
      apply("head", .025 * Math.sin(frame.clock.elapsedTime * 3.6), 0, .035 * Math.sin(frame.clock.elapsedTime * 2.2));
      return;
    }

    if (state === "talking") {
      const gesture = Math.sin(frame.clock.elapsedTime * 4.2);
      apply("upperArmR", -.22 - Math.max(0, gesture) * .22, 0, -.1);
      apply("foreArmR", -.22 - Math.max(0, gesture) * .28);
      apply("upperArmL", -.08 - Math.max(0, -gesture) * .14, 0, .06);
      return;
    }

    // Reset overlay-only walking joints as soon as the action changes so feet
    // settle flat on the terrain during idle, listening, and celebrations.
    for (const name of ["lowerLegL", "lowerLegR", "footL", "footR"]) apply(name);
  });
  return null;
}

/** Temporary visual identity layer for the generic rigs; omitted when production Wise/Nova GLBs exist. */
function CharacterPlaceholderStyle({ character }: { character: JourneyCharacter }) {
  const wise = character === "wise";
  const accent = wise ? "#2f6fe6" : "#f18424";
  return <group>
    <mesh position={[0, .7, .05]} scale={[.53, .39, .3]}>
      <sphereGeometry args={[1, 24, 18]} />
      <meshStandardMaterial color="#f5f7ff" metalness={.65} roughness={.25} />
    </mesh>
    <mesh position={[0, .7, .34]} scale={[.4, .2, .07]}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshStandardMaterial color="#09162b" metalness={.5} roughness={.16} emissive="#0b355b" emissiveIntensity={.28} />
    </mesh>
    <pointLight position={[0, .7, .52]} color="#42dfff" intensity={.62} distance={1.4} />
    <mesh position={[-.46, .72, .04]} rotation={[0, Math.PI / 2, 0]}>
      <torusGeometry args={[.14, .047, 10, 20]} />
      <meshStandardMaterial color="#ffbf37" metalness={.6} roughness={.22} />
    </mesh>
    <mesh position={[.46, .72, .04]} rotation={[0, Math.PI / 2, 0]}>
      <torusGeometry args={[.14, .047, 10, 20]} />
      <meshStandardMaterial color="#ffbf37" metalness={.6} roughness={.22} />
    </mesh>
    {wise ? <mesh position={[0, .3, -.18]} rotation={[.16, 0, 0]}>
      <planeGeometry args={[.92, 1.12]} />
      <meshStandardMaterial color={accent} metalness={.18} roughness={.7} side={THREE.DoubleSide} />
    </mesh> : <group position={[0, .2, -.28]}>
      <mesh><boxGeometry args={[.48, .46, .2]} /><meshStandardMaterial color={accent} metalness={.28} roughness={.45} /></mesh>
      <mesh position={[0, .03, -.12]}><boxGeometry args={[.28, .1, .03]} /><meshStandardMaterial color="#ffc45b" emissive="#c66a10" emissiveIntensity={.2} /></mesh>
    </group>}
  </group>;
}
