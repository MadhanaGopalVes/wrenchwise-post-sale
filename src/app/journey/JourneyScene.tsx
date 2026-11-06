"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Html, Line, OrbitControls, Sparkles, Stars, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { journeyStages, type JourneyStageIndex } from "@/lib/journey-playground";

type Vec3 = [number, number, number];
const stops: Vec3[] = [[-6.2, .12, .28], [-4.15, .12, -.58], [-2.1, .12, .32], [0, .12, -.6], [2.05, .12, .3], [4.12, .12, -.56], [6.18, .12, .25]];
const colours = ["#58de8d", "#37d49b", "#ffc54b", "#7ea6ff", "#b596ff", "#50d4f2", "#62e2ae"];
const icons = ["↗", "⌂", "☎", "▣", "▱", "₹", "✓"];

export default function JourneyScene({ stage, playing, narrationEnabled }: { stage: JourneyStageIndex; playing: boolean; narrationEnabled: boolean }) {
  return <div className="journeyCanvas" aria-label="Animated three dimensional learner journey">
    <Canvas shadows dpr={[1, 1.45]} camera={{ position: [0, 6.8, 14.1], fov: 39 }} gl={{ antialias: true, powerPreference: "high-performance" }} fallback={<div className="journeySceneFallback">3D view is unavailable. Use the caption below to follow the guided journey.</div>}>
      <color attach="background" args={["#071634"]} /><fog attach="fog" args={["#071634", 14, 25]} />
      <ambientLight intensity={1.12} /><hemisphereLight args={["#b0c7ff", "#173d4e", 1.5]} /><directionalLight castShadow position={[5, 10, 8]} intensity={2.35} color="#ffe0ae" shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <World stage={stage} playing={playing} narrationEnabled={narrationEnabled} />
      <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={.86} maxPolarAngle={.98} minAzimuthAngle={-.28} maxAzimuthAngle={.28} target={[0, 1, 0]} />
    </Canvas>
  </div>;
}

function World({ stage, playing, narrationEnabled }: { stage: JourneyStageIndex; playing: boolean; narrationEnabled: boolean }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(stops.map(([x, y, z]) => new THREE.Vector3(x, y + .65, z)), false, "centripetal"), []);
  return <group>
    <Backdrop /><Stars radius={42} depth={18} count={380} factor={1.7} saturation={0} fade speed={.25} /><Sparkles count={38} scale={[17, 5, 7]} size={1.35} speed={.2} color="#d7e5ff" />
    <Ground /><Water /><JourneyPath curve={curve} stage={stage} />
    {journeyStages.map((item, index) => <Station key={item.key} index={index} title={item.title} icon={icons[index]} colour={colours[index]} active={stage === index} done={stage > index} position={stops[index]} />)}
    <Traveller curve={curve} stage={stage} moving={playing} type="learner" offset={0} /><Traveller curve={curve} stage={stage} moving={playing} type="guide" offset={-.04} speaking={narrationEnabled && playing} />
    <ContactShadows position={[0, .02, 0]} opacity={.44} scale={18} blur={2.4} far={5} />
  </group>;
}

function Backdrop() {
  const texture = useTexture("/journey-island-v1.png");
  return <mesh position={[0, 4.15, -7.2]}><planeGeometry args={[22, 12.4]} /><meshBasicMaterial map={texture} fog={false} /></mesh>;
}
function Ground() { return <group><mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[8.65, 72]} /><meshStandardMaterial color="#2f895c" roughness={.95} /></mesh><mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, .012, 0]}><circleGeometry args={[7.9, 72]} /><meshStandardMaterial color="#459c63" roughness={1} /></mesh>{([-7.6, -5.45, -3.2, -1, 1.15, 3.2, 5.45, 7.5] as number[]).map((x, index) => <Pine key={x} position={[x, .05, index % 2 ? 2.75 : -2.85]} />)}</group>; }
function Water() { const river = useRef<THREE.Mesh>(null); const fall = useRef<THREE.Group>(null); useFrame((state) => { if (river.current) river.current.position.z = -2.82 + Math.sin(state.clock.elapsedTime * .8) * .05; if (fall.current) fall.current.position.y = 2.35 + Math.sin(state.clock.elapsedTime * 1.6) * .08; }); return <group><mesh ref={river} rotation={[-Math.PI / 2, 0, 0]} position={[0, .024, -2.82]}><planeGeometry args={[17, 1.65]} /><meshStandardMaterial color="#0f9dd7" metalness={.35} roughness={.18} emissive="#0a5d96" emissiveIntensity={.24} /></mesh><group ref={fall} position={[0, 2.35, -6.7]}>{[-.45, -.15, .15, .45].map((x) => <mesh key={x} position={[x, 0, 0]}><boxGeometry args={[.18, 2.15, .1]} /><meshStandardMaterial color="#a8f1ff" emissive="#34bde8" emissiveIntensity={.7} transparent opacity={.67} /></mesh>)}</group></group>; }
function Pine({ position }: { position: Vec3 }) { const tree = useRef<THREE.Group>(null); useFrame((state) => { if (tree.current) tree.current.rotation.z = Math.sin(state.clock.elapsedTime * .55 + position[0]) * .025; }); return <group ref={tree} position={position} scale={.72}><mesh castShadow position={[0, .45, 0]}><cylinderGeometry args={[.12, .17, .9, 7]} /><meshStandardMaterial color="#704632" /></mesh><mesh castShadow position={[0, 1.22, 0]}><coneGeometry args={[.68, 1.75, 7]} /><meshStandardMaterial color="#136046" /></mesh><mesh castShadow position={[.1, 1.58, .03]}><coneGeometry args={[.46, 1.08, 7]} /><meshStandardMaterial color="#32a366" /></mesh></group>; }

function JourneyPath({ curve, stage }: { curve: THREE.Curve<THREE.Vector3>; stage: JourneyStageIndex }) { const points = curve.getPoints(140); return <group><Line points={points.map((point) => new THREE.Vector3(point.x, .08, point.z))} color="#f2dfad" lineWidth={7} /><Line points={points.slice(0, Math.max(2, Math.round((stage / 6) * points.length))).map((point) => new THREE.Vector3(point.x, .115, point.z))} color="#63ec9f" lineWidth={10} /></group>; }

function Station({ index, title, icon, colour, active, done, position }: { index: number; title: string; icon: string; colour: string; active: boolean; done: boolean; position: Vec3 }) {
  const lamp = useRef<THREE.PointLight>(null); useFrame((state) => { if (lamp.current) lamp.current.intensity = (active ? 4.6 : done ? 2 : 1) + Math.sin(state.clock.elapsedTime * 3 + index) * .18; });
  return <group position={position}><mesh receiveShadow position={[0, .1, 0]}><cylinderGeometry args={[.92, 1.06, .22, 8]} /><meshStandardMaterial color={active ? "#6b4a18" : done ? "#1a6e48" : "#263e66"} /></mesh><mesh castShadow position={[0, .72, 0]}><boxGeometry args={[.93, 1.2, .78]} /><meshStandardMaterial color={active ? "#bc7820" : done ? "#268057" : "#3d6598"} /></mesh><mesh castShadow position={[0, 1.57, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[.78, .58, 4]} /><meshStandardMaterial color={active ? "#ffd06a" : colour} /></mesh><Landmark index={index} active={active} colour={colour} /><pointLight ref={lamp} position={[0, 1.88, .32]} distance={3.4} color={active ? "#ffca55" : colour} />
    <Html position={[0, 2.45, 0]} center distanceFactor={10} transform sprite><div className={`journey3dLabel ${active ? "current" : done ? "done" : ""}`}><b>{icon}</b><span>{title}</span></div></Html>{active && <Html position={[0, 3.12, 0]} center distanceFactor={10} transform sprite><div className="journey3dAttention">Guide is explaining</div></Html>}
  </group>;
}
function Landmark({ index, active, colour }: { index: number; active: boolean; colour: string }) { const glow = active ? .65 : .25; if (index === 2) return <group position={[0, 2.12, .02]}><mesh rotation={[0, 0, -.35]}><torusGeometry args={[.3, .1, 10, 20, Math.PI]} /><meshStandardMaterial color="#fff0bc" emissive="#f4a328" emissiveIntensity={glow} /></mesh><mesh position={[0, -.08, 0]}><boxGeometry args={[.16, .4, .14]} /><meshStandardMaterial color="#fff0bc" /></mesh></group>; if (index === 4) return <group position={[0, 2.1, .03]}><mesh><boxGeometry args={[.62, .35, .08]} /><meshStandardMaterial color="#e7f2ff" emissive={colour} emissiveIntensity={glow} /></mesh><mesh position={[0, -.27, 0]}><boxGeometry args={[.42, .06, .08]} /><meshStandardMaterial color="#e7f2ff" /></mesh></group>; return <mesh position={[0, 2.1, .02]}><sphereGeometry args={[.28, 12, 9]} /><meshStandardMaterial color="#eff8ff" emissive={colour} emissiveIntensity={glow} /></mesh>; }

function Traveller({ curve, stage, moving, type, offset, speaking = false }: { curve: THREE.CatmullRomCurve3; stage: JourneyStageIndex; moving: boolean; type: "learner" | "guide"; offset: number; speaking?: boolean }) {
  const group = useRef<THREE.Group>(null); const arm = useRef<THREE.Group>(null); const progress = useRef(Math.max(0, stage / 6 + offset));
  useFrame((state, delta) => { const target = Math.max(0, Math.min(.995, stage / 6 + offset)); progress.current = THREE.MathUtils.damp(progress.current, target, moving ? .95 : 4, delta); const point = curve.getPointAt(progress.current); const tangent = curve.getTangentAt(Math.min(.995, progress.current + .015)); group.current?.position.set(point.x, point.y, point.z); group.current?.lookAt(point.x + tangent.x, point.y, point.z + tangent.z); if (group.current) group.current.position.y += Math.sin(state.clock.elapsedTime * (moving ? 8 : 2.5) + offset) * (moving ? .065 : .018); if (arm.current) arm.current.rotation.x = speaking ? Math.sin(state.clock.elapsedTime * 4) * .4 - .5 : moving ? Math.sin(state.clock.elapsedTime * 8) * .35 : 0; });
  const learner = type === "learner"; return <group ref={group} scale={1.05}><mesh castShadow position={[0, .35, 0]}><sphereGeometry args={[.22, 16, 13]} /><meshStandardMaterial color="#ffcaab" /></mesh><mesh castShadow position={[0, -.07, 0]}><capsuleGeometry args={[.24, .62, 8, 12]} /><meshStandardMaterial color={learner ? "#f2b94c" : "#3e82e5"} /></mesh><mesh castShadow position={[0, .59, .01]}><sphereGeometry args={[.25, 16, 13]} /><meshStandardMaterial color={learner ? "#493026" : "#172c5f"} /></mesh><group ref={arm} position={[.29, .02, 0]}><mesh castShadow rotation={[0, 0, -.32]}><capsuleGeometry args={[.075, .42, 6, 9]} /><meshStandardMaterial color={learner ? "#f2b94c" : "#3e82e5"} /></mesh></group><mesh castShadow position={[-.29, .02, 0]} rotation={[0, 0, .32]}><capsuleGeometry args={[.075, .42, 6, 9]} /><meshStandardMaterial color={learner ? "#f2b94c" : "#3e82e5"} /></mesh>{learner ? <mesh castShadow position={[0, -.52, 0]}><boxGeometry args={[.42, .19, .22]} /><meshStandardMaterial color="#4f73b9" /></mesh> : <group><mesh position={[0, .42, .22]}><torusGeometry args={[.24, .04, 8, 18, Math.PI]} /><meshStandardMaterial color="#e4f6ff" /></mesh><mesh position={[.23, .35, .22]}><sphereGeometry args={[.06, 10, 8]} /><meshStandardMaterial color="#e4f6ff" /></mesh></group>}{type === "guide" && speaking && <Html position={[0, 1.55, 0]} center distanceFactor={9} transform sprite><div className="journey3dSpeech">I’ll explain this step.</div></Html>}</group>;
}
