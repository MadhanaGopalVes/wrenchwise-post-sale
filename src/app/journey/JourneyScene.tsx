"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Cloud, ContactShadows, Html, Line, OrbitControls, Sparkles, Stars } from "@react-three/drei";
import * as THREE from "three";
import { journeyStages, type JourneyStageIndex } from "@/lib/journey-playground";

type Vec3 = [number, number, number];
const stops: Vec3[] = [[-8, 0, 1.1], [-5.3, 0, -1.15], [-2.45, 0, .82], [.5, 0, -1.05], [3.45, 0, .82], [6.15, 0, -1.1], [8.65, 0, .82]];
const palettes = ["#41d781", "#31c98a", "#ffb53c", "#6797ff", "#ad8cff", "#39bad9", "#55dba2"];
const icons = ["↗", "⌂", "☎", "▣", "▱", "₹", "✓"];

export default function JourneyScene({ stage, playing, guided, narrationEnabled }: { stage: JourneyStageIndex; playing: boolean; guided: boolean; narrationEnabled: boolean }) {
  return <div className="journeyCanvas" aria-label="Animated three dimensional learner journey">
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 10.5, 17.5], fov: 42 }} gl={{ antialias: true, powerPreference: "high-performance" }} fallback={<div className="journeySceneFallback">3D view is unavailable. Use the stage captions to follow the journey.</div>}>
      <color attach="background" args={["#071733"]} /><fog attach="fog" args={["#071733", 16, 30]} />
      <ambientLight intensity={1.45} /><hemisphereLight args={["#91b8ff", "#10354d", 1.6]} />
      <directionalLight castShadow position={[8, 14, 8]} intensity={2.5} color="#ffe1ae" shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <World stage={stage} playing={playing} guided={guided} narrationEnabled={narrationEnabled} />
      <OrbitControls enablePan={false} minDistance={13} maxDistance={23} minPolarAngle={.72} maxPolarAngle={1.18} target={[.2, 0, 0]} />
    </Canvas>
  </div>;
}

function World({ stage, playing, guided, narrationEnabled }: { stage: JourneyStageIndex; playing: boolean; guided: boolean; narrationEnabled: boolean }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(stops.map(([x, y, z]) => new THREE.Vector3(x, y + .42, z)), false, "centripetal"), []);
  return <group>
    <Stars radius={55} depth={20} count={550} factor={2} saturation={0} fade speed={.35} />
    <Sparkles count={48} scale={[23, 5, 12]} size={1.25} speed={.18} color="#a7c6ff" />
    <IslandWorld /><JourneyPath curve={curve} stage={stage} />
    {journeyStages.map((item, index) => <Station key={item.key} index={index} title={item.title} icon={icons[index]} colour={palettes[index]} current={stage === index} complete={stage > index} position={stops[index]} />)}
    <Traveller curve={curve} stage={stage} moving={playing && guided} kind="learner" offset={0} />
    <Traveller curve={curve} stage={stage} moving={playing && guided} kind="guide" offset={-.055} narrating={narrationEnabled} />
    <ContactShadows position={[0, -.05, 0]} opacity={.42} scale={25} blur={2.1} far={6} />
  </group>;
}

function IslandWorld() {
  return <group>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -.22, 0]}><circleGeometry args={[14.6, 88]} /><meshStandardMaterial color="#164866" roughness={.9} /></mesh>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -.11, 0]}><circleGeometry args={[12.25, 88]} /><meshStandardMaterial color="#2e815f" roughness={.96} /></mesh>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -.07, 0]}><circleGeometry args={[10.8, 88]} /><meshStandardMaterial color="#3b9a64" roughness={1} /></mesh>
    <River /><Bridge />
    {([[-10.2, -3.5], [-9.25, 3.1], [-7.05, 3.9], [-4.2, 3.7], [-.6, 4.1], [2.4, 3.6], [5.4, 3.9], [8.2, 3.25], [10.25, -3.4], [-6.9, -4.2], [-1.4, -4.8], [4.2, -4.5], [7.9, -3.8]] as [number, number][]).map(([x, z], index) => <Pine key={index} position={[x, .08, z]} scale={index % 3 === 0 ? 1.25 : .85} />)}
    <Cloud position={[-7.2, 5.2, -5.7]} opacity={.32} speed={.1} segments={14} bounds={[2.6, .8, .8]} color="#95b8f4" />
    <Cloud position={[5.8, 4.3, -5.2]} opacity={.28} speed={.08} segments={14} bounds={[2.1, .7, .7]} color="#b7cbf7" />
  </group>;
}

function River() { return <group><mesh rotation={[-Math.PI / 2, 0, -.1]} position={[.3, -.025, 3.1]}><planeGeometry args={[3.4, 15, 1, 1]} /><meshStandardMaterial color="#208dca" metalness={.25} roughness={.23} /></mesh><mesh rotation={[-Math.PI / 2, 0, .45]} position={[6.1, -.02, -1.7]}><planeGeometry args={[2.25, 8.3, 1, 1]} /><meshStandardMaterial color="#258fcd" metalness={.25} roughness={.23} /></mesh></group>; }
function Bridge() { return <group position={[.55, .18, 3.2]} rotation={[0, 0, -.1]}><mesh castShadow><boxGeometry args={[2.4, .18, 1.1]} /><meshStandardMaterial color="#925d35" /></mesh>{[-.8, -.25, .25, .8].map((x) => <mesh key={x} castShadow position={[x, .28, 0]}><boxGeometry args={[.09, .46, 1.25]} /><meshStandardMaterial color="#e4b57b" /></mesh>)}</group>; }
function Pine({ position, scale }: { position: Vec3; scale: number }) { return <group position={position} scale={scale}><mesh castShadow position={[0, .43, 0]}><cylinderGeometry args={[.12, .17, .86, 7]} /><meshStandardMaterial color="#704631" /></mesh><mesh castShadow position={[0, 1.2, 0]}><coneGeometry args={[.72, 1.7, 7]} /><meshStandardMaterial color="#145a47" /></mesh><mesh castShadow position={[.1, 1.62, .06]}><coneGeometry args={[.48, 1.2, 7]} /><meshStandardMaterial color="#279460" /></mesh></group>; }

function JourneyPath({ curve, stage }: { curve: THREE.Curve<THREE.Vector3>; stage: JourneyStageIndex }) {
  const completed = curve.getPoints(120).slice(0, Math.max(2, Math.round(120 * (stage / 6))));
  return <group><Line points={curve.getPoints(120).map((point) => new THREE.Vector3(point.x, .06, point.z))} color="#dce6d2" lineWidth={4} transparent opacity={.78} /><Line points={completed.map((point) => new THREE.Vector3(point.x, .1, point.z))} color="#63ed9b" lineWidth={7} /></group>;
}

function Station({ index, title, icon, colour, current, complete, position }: { index: number; title: string; icon: string; colour: string; current: boolean; complete: boolean; position: Vec3 }) {
  const [x, , z] = position;
  const height = index === 6 ? 2.05 : index === 2 ? 1.72 : 1.45;
  return <group position={[x, 0, z]}>
    <mesh receiveShadow position={[0, .1, 0]}><cylinderGeometry args={[1.2, 1.36, .22, 9]} /><meshStandardMaterial color={current ? "#704e1e" : complete ? "#145d46" : "#23426b"} /></mesh>
    <mesh castShadow position={[0, height / 2 + .2, 0]}><boxGeometry args={[1.22, height, 1.05]} /><meshStandardMaterial color={current ? "#b3711f" : complete ? "#23784f" : "#3e5f92"} roughness={.68} /></mesh>
    <mesh castShadow position={[0, height + .37, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[.98, .68, 4]} /><meshStandardMaterial color={current ? "#ffd061" : complete ? "#61dc9d" : colour} /></mesh>
    <StationFeature index={index} height={height} colour={colour} current={current} />
    <pointLight position={[0, height + .6, .25]} intensity={current ? 5.2 : complete ? 2.8 : 1.35} distance={4} color={current ? "#ffca52" : complete ? "#65ef9b" : colour} />
    <Html position={[0, height + 1.35, 0]} center distanceFactor={11} transform sprite><div className={`journey3dLabel ${current ? "current" : complete ? "done" : ""}`}><b>{icon}</b><span>{title}</span></div></Html>
    {current && <Html position={[0, height + 2.15, 0]} center distanceFactor={11} transform sprite><div className="journey3dAttention">{index === 2 ? "Guide is explaining" : "Current stage"}</div></Html>}
  </group>;
}

function StationFeature({ index, height, colour, current }: { index: number; height: number; colour: string; current: boolean }) {
  if (index === 0) return <group position={[0, height + .74, 0]}><mesh rotation={[0, 0, -.5]}><boxGeometry args={[.64, .18, .22]} /><meshStandardMaterial color="#eaf3ff" /></mesh><mesh rotation={[0, 0, .5]}><boxGeometry args={[.64, .18, .22]} /><meshStandardMaterial color="#eaf3ff" /></mesh></group>;
  if (index === 1) return <mesh position={[0, height + .72, .02]}><sphereGeometry args={[.35, 14, 10]} /><meshStandardMaterial color="#f2fff6" emissive="#249b6c" emissiveIntensity={.28} /></mesh>;
  if (index === 2) return <group position={[0, height + .72, 0]} rotation={[0, 0, -.4]}><mesh><torusGeometry args={[.3, .09, 10, 20, Math.PI]} /><meshStandardMaterial color="#fff2bf" emissive="#e98e25" emissiveIntensity={current ? .65 : .2} /></mesh><mesh position={[0, -.06, 0]}><boxGeometry args={[.16, .42, .14]} /><meshStandardMaterial color="#fff2bf" /></mesh></group>;
  if (index === 3) return <mesh position={[0, height + .72, 0]}><boxGeometry args={[.68, .46, .08]} /><meshStandardMaterial color="#e7efff" emissive={colour} emissiveIntensity={.25} /></mesh>;
  if (index === 4) return <group position={[0, height + .72, 0]}><mesh><boxGeometry args={[.7, .42, .12]} /><meshStandardMaterial color="#edf5ff" /></mesh><mesh position={[0, -.32, 0]}><boxGeometry args={[.42, .08, .1]} /><meshStandardMaterial color="#edf5ff" /></mesh></group>;
  if (index === 5) return <mesh position={[0, height + .72, 0]}><torusGeometry args={[.31, .1, 10, 20]} /><meshStandardMaterial color="#d9fff0" emissive={colour} emissiveIntensity={.28} /></mesh>;
  return <group position={[0, height + .78, 0]}><mesh><cylinderGeometry args={[.07, .07, .82, 8]} /><meshStandardMaterial color="#f0df9c" /></mesh><mesh position={[.23, .2, 0]}><planeGeometry args={[.43, .26]} /><meshStandardMaterial color="#ffbd44" side={THREE.DoubleSide} /></mesh></group>;
}

function Traveller({ curve, stage, moving, kind, offset, narrating = false }: { curve: THREE.CatmullRomCurve3; stage: JourneyStageIndex; moving: boolean; kind: "learner" | "guide"; offset: number; narrating?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const progress = useRef(Math.max(0, stage / 6 + offset));
  const arm = useRef<THREE.Group>(null);
  useEffect(() => { /* Live data changes the destination only; it never changes the ticket. */ }, [stage]);
  useFrame((state, delta) => {
    const target = Math.max(0, Math.min(.997, stage / 6 + offset));
    progress.current = THREE.MathUtils.damp(progress.current, target, moving ? 1.25 : 4.6, delta);
    const point = curve.getPointAt(progress.current);
    const tangent = curve.getTangentAt(Math.min(.997, progress.current + .01));
    group.current?.position.set(point.x, point.y, point.z);
    group.current?.lookAt(point.x + tangent.x, point.y, point.z + tangent.z);
    if (group.current) group.current.position.y += Math.sin(state.clock.elapsedTime * (moving ? 10 : 3) + offset * 10) * (moving ? .055 : .017);
    if (arm.current) arm.current.rotation.x = narrating ? Math.sin(state.clock.elapsedTime * 4) * .35 - .55 : moving ? Math.sin(state.clock.elapsedTime * 10) * .35 : 0;
  });
  const learner = kind === "learner";
  return <group ref={group} scale={.62}>
    <mesh castShadow position={[0, .14, 0]}><sphereGeometry args={[.2, 14, 12]} /><meshStandardMaterial color="#ffc7a4" /></mesh>
    <mesh castShadow position={[0, -.18, 0]}><capsuleGeometry args={[.2, .48, 8, 12]} /><meshStandardMaterial color={learner ? "#f2b64e" : "#417ee2"} /></mesh>
    <mesh castShadow position={[0, .31, .005]}><sphereGeometry args={[.22, 14, 12]} /><meshStandardMaterial color={learner ? "#4c332a" : "#192f63"} /></mesh>
    <group ref={arm} position={[.24, -.07, 0]}><mesh castShadow rotation={[0, 0, -.34]}><capsuleGeometry args={[.07, .34, 6, 9]} /><meshStandardMaterial color={learner ? "#f2b64e" : "#417ee2"} /></mesh></group>
    <mesh castShadow position={[-.24, -.07, 0]} rotation={[0, 0, .34]}><capsuleGeometry args={[.07, .34, 6, 9]} /><meshStandardMaterial color={learner ? "#f2b64e" : "#417ee2"} /></mesh>
    {learner ? <mesh castShadow position={[0, -.56, 0]}><boxGeometry args={[.34, .14, .18]} /><meshStandardMaterial color="#4e71b7" /></mesh> : <group><mesh position={[0, .25, .18]}><torusGeometry args={[.2, .035, 8, 18, Math.PI]} /><meshStandardMaterial color="#d4edff" /></mesh><mesh position={[.19, .2, .18]}><sphereGeometry args={[.055, 10, 8]} /><meshStandardMaterial color="#d4edff" /></mesh></group>}
    {kind === "guide" && narrating && <Html position={[0, 1.2, 0]} center distanceFactor={10} transform sprite><div className="journey3dSpeech">I’ll guide you through this step.</div></Html>}
  </group>;
}
