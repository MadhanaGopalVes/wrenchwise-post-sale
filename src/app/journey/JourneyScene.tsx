"use client";

import { useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { journeyStages, type JourneyStageIndex } from "@/lib/journey-playground";

const stops: [number, number, number][] = [[-8, 0, 1], [-5.2, 0, -1.2], [-2.3, 0, .7], [.7, 0, -1], [3.5, 0, .85], [6.2, 0, -1.1], [8.8, 0, .8]];
const stationColors = ["#39ce73", "#39ce73", "#f6af3a", "#6583bd", "#6583bd", "#6583bd", "#7898d6"];
const stationSymbols = ["↗", "⌂", "☎", "▣", "▱", "₹", "✓"];

export default function JourneyScene({ stage, playing, guided }: { stage: JourneyStageIndex; playing: boolean; guided: boolean }) {
  return <div className="journeyCanvas" aria-label="Animated 3D learner journey"><Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 11, 16], fov: 43 }}>
    <color attach="background" args={["#12244a"]} /><fog attach="fog" args={["#12244a", 15, 29]} />
    <ambientLight intensity={1.35} /><directionalLight castShadow position={[6, 12, 8]} intensity={2.2} color="#ffddb0" shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
    <hemisphereLight args={["#88adff", "#173755", 1.4]} />
    <World stage={stage} playing={playing} guided={guided} />
    <OrbitControls enablePan={false} minDistance={13} maxDistance={23} minPolarAngle={.72} maxPolarAngle={1.24} target={[.3, 0, 0]} />
  </Canvas></div>;
}

function World({ stage, playing, guided }: { stage: JourneyStageIndex; playing: boolean; guided: boolean }) {
  const curve = useRef(new THREE.CatmullRomCurve3(stops.map(([x, y, z]) => new THREE.Vector3(x, y + .44, z)), false, "centripetal"));
  return <group>
    <Ground /><Path curve={curve.current} />
    {journeyStages.map((item, index) => <Station key={item.key} index={index} title={item.title} symbol={stationSymbols[index]} colour={stationColors[index]} current={stage === index} completed={stage > index} position={stops[index]} />)}
    <Character curve={curve.current} stage={stage} walking={playing && guided} role="learner" offset={0} />
    <Character curve={curve.current} stage={stage} walking={playing && guided} role="guide" offset={-.045} />
    <Cloud position={[-7, 5, -5]} scale={1.4} /><Cloud position={[5.5, 4.3, -4]} scale={.95} />
  </group>;
}

function Ground() { return <group><mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[15, 72]} /><meshStandardMaterial color="#1b5c4c" roughness={.92} /></mesh><mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -.015, 0]}><circleGeometry args={[11.8, 72]} /><meshStandardMaterial color="#257454" roughness={.95} /></mesh>{[[-10, -3], [-8, 4], [-5, 4], [1, 4], [6, 4], [10, -3]].map(([x, z], index) => <Tree key={index} position={[x, .1, z]} />)}</group>; }
function Path({ curve }: { curve: THREE.Curve<THREE.Vector3> }) { const points = curve.getPoints(150).map((point) => new THREE.Vector3(point.x, .07, point.z)); return <Line points={points} color="#f0d9a5" lineWidth={5} />; }
function Tree({ position }: { position: [number, number, number] }) { return <group position={position}><mesh castShadow position={[0, .55, 0]}><cylinderGeometry args={[.13, .18, 1.1, 7]} /><meshStandardMaterial color="#5d4331" /></mesh><mesh castShadow position={[0, 1.42, 0]}><coneGeometry args={[.7, 1.55, 7]} /><meshStandardMaterial color="#1a563e" /></mesh><mesh castShadow position={[.14, 1.72, .05]}><coneGeometry args={[.48, 1.1, 7]} /><meshStandardMaterial color="#2a7b50" /></mesh></group>; }
function Cloud({ position, scale }: { position: [number, number, number]; scale: number }) { return <group position={position} scale={scale}>{[[0, 0, 0], [.6, .08, 0], [1.1, -.08, 0], [.34, .28, 0]].map((point, index) => <mesh key={index} position={point as [number, number, number]}><sphereGeometry args={[.44, 16, 12]} /><meshStandardMaterial color="#9cb9ed" transparent opacity={.55} /></mesh>)}</group>; }

function Station({ index, title, symbol, colour, current, completed, position }: { index: number; title: string; symbol: string; colour: string; current: boolean; completed: boolean; position: [number, number, number] }) {
  const [x, , z] = position;
  return <group position={[x, 0, z]}>
    <mesh castShadow receiveShadow position={[0, .12, 0]}><cylinderGeometry args={[1.1, 1.28, .24, 7]} /><meshStandardMaterial color={current ? "#77511e" : completed ? "#176544" : "#253b62"} /></mesh>
    <mesh castShadow position={[0, .8, 0]}><boxGeometry args={[1.18, 1.22, 1.02]} /><meshStandardMaterial color={current ? "#6a481b" : "#344c75"} roughness={.72} /></mesh>
    <mesh castShadow position={[0, 1.51, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[.96, .64, 4]} /><meshStandardMaterial color={current ? "#d48125" : "#54729e"} /></mesh>
    <pointLight position={[0, 1.8, .4]} intensity={current ? 4 : completed ? 2.3 : 1.15} distance={4} color={current ? "#ffb447" : completed ? "#57ee9a" : "#86a9ff"} />
    <Html position={[0, 2.35, 0]} center distanceFactor={11} transform sprite><div className={`journey3dLabel ${current ? "current" : completed ? "done" : ""}`}><b>{symbol}</b><span>{title}</span></div></Html>
    {current && <Html position={[0, 3.15, 0]} center distanceFactor={11} transform sprite><div className="journey3dAttention">{index === 2 ? "Follow-up needed" : "Current stage"}</div></Html>}
  </group>;
}

function Character({ curve, stage, walking, role, offset }: { curve: THREE.CatmullRomCurve3; stage: JourneyStageIndex; walking: boolean; role: "learner" | "guide"; offset: number }) {
  const group = useRef<THREE.Group>(null);
  const progress = useRef(Math.max(0, stage / (journeyStages.length - 1) + offset));
  useEffect(() => { /* Target is read from the live or guided stage; motion interpolates without changing data. */ }, [stage]);
  useFrame((state, delta) => {
    const target = Math.max(0, Math.min(.999, stage / (journeyStages.length - 1) + offset));
    progress.current = THREE.MathUtils.damp(progress.current, target, walking ? 1.5 : 4.5, delta);
    const point = curve.getPointAt(progress.current);
    const tangent = curve.getTangentAt(Math.min(.999, progress.current + .01));
    group.current?.position.set(point.x, point.y, point.z);
    group.current?.lookAt(point.x + tangent.x, point.y, point.z + tangent.z);
    if (group.current) group.current.position.y += Math.sin(state.clock.elapsedTime * (walking ? 9 : 3) + (role === "guide" ? 1 : 0)) * (walking ? .05 : .018);
  });
  const learner = role === "learner";
  return <group ref={group} scale={.55}>
    <mesh castShadow position={[0, .17, 0]}><sphereGeometry args={[.18, 12, 12]} /><meshStandardMaterial color={learner ? "#ffd4a8" : "#d4edff"} /></mesh>
    <mesh castShadow position={[0, -.12, 0]}><capsuleGeometry args={[.18, .38, 7, 12]} /><meshStandardMaterial color={learner ? "#d79a3a" : "#3977d9"} /></mesh>
    <mesh castShadow position={[0, .28, 0]}><sphereGeometry args={[.205, 12, 12]} /><meshStandardMaterial color={learner ? "#5a3826" : "#1d315c"} /></mesh>
    {role === "guide" && <Html position={[0, .95, 0]} center distanceFactor={10} transform sprite><div className="journey3dSpeech">I’ll explain what happens here.</div></Html>}
  </group>;
}
