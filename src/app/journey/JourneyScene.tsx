"use client";

import { Component, Suspense, type ErrorInfo, type MutableRefObject, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Clone, Html, Line, Sparkles, Stars, useAnimations, useGLTF } from "@react-three/drei";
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

type Destination = {
  id: string;
  stage: JourneyStageIndex;
  dialogueStage: JourneyStageIndex;
  buildingId: string;
  entryWaypoint: Vec3;
  departureWaypoint: Vec3;
  entrance: Vec3;
  interaction: Record<JourneyCharacter, Vec3>;
  facing: Vec3;
  signPosition: Vec3;
  signReference: string;
  arrival: Record<JourneyCharacter, JourneyCharacterState>;
};

const navigationLaneZ = 2.62;
const destinationIds = ["sales-handover", "onboarding-queue", "operations-call", "learner-ticket", "training-access", "emi-collections", "journey-complete"] as const;
const destinations: Destination[] = stops.map(([x, , z], index) => ({
  id: destinationIds[index],
  stage: index as JourneyStageIndex,
  dialogueStage: index as JourneyStageIndex,
  buildingId: `journey-station-${index + 1}`,
  entryWaypoint: [x, .22, navigationLaneZ],
  departureWaypoint: [x, .22, navigationLaneZ],
  entrance: [x, .22, z + .92],
  interaction: {
    wise: [x - .62, .22, z + 1.42],
    nova: [x + .72, .22, z + 1.58],
  },
  facing: [x, .72, z + .2],
  signPosition: [x, 1.42, z + .82],
  signReference: `${destinationIds[index]}-sign`,
  arrival: { wise: "idle", nova: "idle" },
}));

const stageColours = ["#5fe7a0", "#53d6a4", "#ffc65a", "#7aa7ff", "#c0a4ff", "#61d8f4", "#74e8af"] as const;
const treePositions: Vec3[] = [
  [-8.15, 0, -2.7], [-6.65, 0, -3.65], [-4.1, 0, -3.95], [-1.45, 0, -4.05],
  [1.4, 0, -4.02], [4.05, 0, -3.82], [6.7, 0, -3.48], [8.12, 0, -2.62],
];
const rockPositions: Vec3[] = [[-6.9, 0, -3.3], [-4.1, 0, -3.1], [-1.4, 0, -3.45], [1.7, 0, -3.25], [4.2, 0, -3.35], [6.7, 0, -3.1], [-7.45, 0, .25], [7.45, 0, .15]];

for (const model of ["/journey-assets/learner.glb", "/journey-assets/guide.glb", "/journey-assets/bridge.glb", "/journey-assets/rock.glb"]) {
  useGLTF.preload(model);
}

type JourneyAssetBoundaryProps = {
  asset: string;
  resetKey: string;
  fallback: ReactNode;
  children: ReactNode;
  onError?: () => void;
};

class JourneyAssetBoundary extends Component<JourneyAssetBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[Journey Playground] Could not load ${this.props.asset}.`, error, info.componentStack);
    this.props.onError?.();
  }

  componentDidUpdate(previous: JourneyAssetBoundaryProps) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function JourneyScene({ stage, travelling, dialogue, onArrival }: { stage: JourneyStageIndex; travelling: boolean; dialogue: JourneyDialogue; onArrival: () => void }) {
  return <div className="journeyCanvas" aria-label="Animated three-dimensional learner journey training world">
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 10.4, 17.2], fov: 34 }} gl={{ antialias: true, powerPreference: "high-performance" }} fallback={<div className="journeySceneFallback">3D training world is unavailable. The written guide remains available below.</div>}>
      <color attach="background" args={["#0a2042"]} />
      <fog attach="fog" args={["#0a2042", 16, 30]} />
      <CinematicCamera />
      <ambientLight intensity={1.28} />
      <hemisphereLight args={["#a5c9ff", "#123c32", 1.5]} />
      <directionalLight castShadow position={[6, 12, 7]} intensity={2.4} color="#ffe7b7" shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <pointLight position={[-8, 5, 2]} intensity={1.25} color="#6ea8ff" distance={16} />
      <Suspense fallback={<EmergencyJourneyWorld stage={stage} />}>
        <TrainingWorld stage={stage} travelling={travelling} dialogue={dialogue} onArrival={onArrival} />
      </Suspense>
    </Canvas>
  </div>;
}

function CinematicCamera() {
  const camera = useThree((state) => state.camera);
  const position = useMemo(() => new THREE.Vector3(0, 10.4, 17.2), []);
  const target = useMemo(() => new THREE.Vector3(0, .62, 0), []);
  useFrame((_, delta) => {
    camera.position.lerp(position, 1 - Math.exp(-delta * 2.6));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  });
  return null;
}

function TrainingWorld({ stage, travelling, dialogue, onArrival }: { stage: JourneyStageIndex; travelling: boolean; dialogue: JourneyDialogue; onArrival: () => void }) {
  const arrivals = useRef(new Set<JourneyCharacter>());
  const arrivalReported = useRef(false);
  useEffect(() => {
    arrivals.current.clear();
    arrivalReported.current = false;
  }, [stage, travelling]);
  function handleArrival(character: JourneyCharacter) {
    arrivals.current.add(character);
    if (!arrivalReported.current && arrivals.current.size === 2) {
      arrivalReported.current = true;
      onArrival();
    }
  }
  return <group>
    <Stars radius={38} depth={20} count={420} factor={1.75} saturation={0} fade speed={0.18} />
    <Sparkles count={54} scale={[18, 5, 8]} size={1.5} speed={0.22} color="#d7ecff" />
    <JourneyWorld stage={stage} />
    <JourneyPath stage={stage} />
    <NovaCharacter stage={stage} travelling={travelling} state={dialogue.characterState.nova} onArrival={() => handleArrival("nova")} />
    <WiseCharacter stage={stage} travelling={travelling} state={dialogue.characterState.wise} onArrival={() => handleArrival("wise")} />
  </group>;
}

/** Core geometry is procedural so an optional asset cannot leave the training world empty. */
function JourneyWorld({ stage }: { stage: JourneyStageIndex }) {
  return <ProceduralJourneyWorld stage={stage} />;
}

/** The runtime world stays procedural until the authored environment has been visually approved. */
function ProceduralJourneyWorld({ stage }: { stage: JourneyStageIndex }) {
  const routeSamples = useMemo(() => navigationRouteSamples("wise"), []);
  const perimeterTrees = useMemo(() => treePositions.filter((position) => isOutsideJourneyClearance(position, routeSamples)), [routeSamples]);
  return <>
    <IslandTerrain />
    <JourneyWaterway />
    {perimeterTrees.map((position, index) => <SwayingTree key={`${position.join("-")}-${index}`} position={position} variant={index % 3} scale={index % 3 === 0 ? 1.16 : index % 2 === 0 ? 1.02 : 1.1} />)}
    {destinations.map((destination, index) => <Station key={destination.id} destination={destination} index={index} active={stage === index} done={stage > index} position={stops[index]} />)}
  </>;
}

function JourneyWaterway() {
  return <Suspense fallback={<FallbackWater />}>
    <JourneyAssetBoundary asset="the journey bridge" resetKey="journey-bridge" fallback={<FallbackWater />}>
      <RiverAndBridge />
    </JourneyAssetBoundary>
  </Suspense>;
}

function FallbackWater() {
  return <mesh receiveShadow position={[0, -.04, -3.25]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[18.5, 2.35]} />
    <meshStandardMaterial color="#147db9" roughness={.16} metalness={.52} emissive="#073f74" emissiveIntensity={.42} />
  </mesh>;
}

/** Last-resort primitives stay renderable when a non-asset scene component throws. */
function EmergencyJourneyWorld({ stage }: { stage: JourneyStageIndex }) {
  const route = useMemo(() => waypointPath(navigationRoutePoints("wise")), []);
  const pathGeometry = useMemo(() => new THREE.TubeGeometry(route, 120, .115, 8, false), [route]);
  return <>
    <IslandTerrain />
    <FallbackWater />
    <mesh geometry={pathGeometry} position={[0, -.01, 0]} receiveShadow><meshStandardMaterial color="#e9d9aa" roughness={.74} /></mesh>
    {destinations.map((destination, index) => <EmergencyStation key={destination.id} index={index} active={stage === index} position={stops[index]} />)}
    <CharacterPlaceholder character="wise" stage={stage} />
    <CharacterPlaceholder character="nova" stage={stage} />
  </>;
}

function EmergencyStation({ index, active, position }: { index: number; active: boolean; position: Vec3 }) {
  const colour = stageColours[index];
  return <group position={position}>
    <mesh castShadow receiveShadow position={[0, .13, 0]}><cylinderGeometry args={[.72, .88, .25, 32]} /><meshStandardMaterial color="#d5e4d0" roughness={.68} /></mesh>
    <mesh castShadow receiveShadow position={[0, .53, 0]}><cylinderGeometry args={[.56, .63, .63, 32]} /><meshStandardMaterial color="#f4f0e6" roughness={.53} /></mesh>
    <mesh castShadow receiveShadow position={[0, 1.18, 0]} scale={[.72, .27, .72]}><sphereGeometry args={[1, 32, 20]} /><meshStandardMaterial color={colour} metalness={.22} roughness={.3} /></mesh>
    <pointLight position={[0, 1.85, .45]} distance={4.4} intensity={active ? 3.8 : .62} color={active ? "#ffd16a" : colour} />
  </group>;
}

/** Keeps all vegetation behind the camera-side travel lane and away from every destination anchor. */
function isOutsideJourneyClearance(position: Vec3, routeSamples: THREE.Vector3[]) {
  if (position[2] > 1.2) return false;
  const routeClearance = 1.15;
  const stationClearance = 2.1;
  const routeDistance = Math.min(...routeSamples.map((point) => Math.hypot(point.x - position[0], point.z - position[2])));
  const anchors = destinations.flatMap((destination) => [destination.entrance, destination.signPosition, destination.interaction.wise, destination.interaction.nova]);
  const anchorDistance = Math.min(...anchors.map(([x, , z]) => Math.hypot(x - position[0], z - position[2])));
  return routeDistance >= routeClearance && anchorDistance >= stationClearance;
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

function navigationRoutePoints(character: JourneyCharacter) {
  return destinations.flatMap((destination, index) => index === 0
    ? [new THREE.Vector3(...destination.interaction[character]), new THREE.Vector3(...destination.departureWaypoint)]
    : [new THREE.Vector3(...destination.entryWaypoint), new THREE.Vector3(...destination.interaction[character]), new THREE.Vector3(...destination.departureWaypoint)]);
}

function waypointPath(points: THREE.Vector3[]) {
  const route = new THREE.CurvePath<THREE.Vector3>();
  for (let index = 1; index < points.length; index += 1) route.add(new THREE.LineCurve3(points[index - 1], points[index]));
  return route;
}

function navigationRouteSamples(character: JourneyCharacter) {
  return waypointPath(navigationRoutePoints(character)).getSpacedPoints(160);
}

/** The front travel lane is a fixed obstacle detour: it never crosses a station footprint. */
function navigationRoute(from: JourneyStageIndex, to: JourneyStageIndex, character: JourneyCharacter) {
  const origin = destinations[from].interaction[character];
  const destination = destinations[to];
  const waypoints = [origin, [origin[0], .22, navigationLaneZ] as Vec3, destination.entryWaypoint, destination.interaction[character]];
  return waypointPath(waypoints.map((point) => new THREE.Vector3(...point)));
}

function JourneyPath({ stage }: { stage: JourneyStageIndex }) {
  const points = useMemo(() => navigationRoutePoints("wise"), []);
  const route = useMemo(() => waypointPath(points), [points]);
  const routeSamples = useMemo(() => route.getSpacedPoints(160), [route]);
  const completeAt = Math.min(routeSamples.length, Math.max(2, stage * 3 + 2));
  const pathTube = useMemo(() => new THREE.TubeGeometry(route, 150, .115, 8, false), [route]);
  return <group>
    <mesh geometry={pathTube} position={[0, -.01, 0]} receiveShadow><meshStandardMaterial color="#e9d9aa" roughness={.74} /></mesh>
    <Line points={routeSamples.slice(0, completeAt).map((point) => new THREE.Vector3(point.x, .18, point.z))} color="#7ff0ad" lineWidth={4} />
    {routeSamples.filter((_, index) => index % 28 === 0).map((point, index) => <GuidanceMarker key={index} position={[point.x, .22, point.z]} complete={index * 28 <= completeAt} />)}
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

function Station({ destination, index, active, done, position }: { destination: Destination; index: number; active: boolean; done: boolean; position: Vec3 }) {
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
    <DestinationStation colour={colour} index={index} destination={destination} />
    <pointLight ref={light} position={[0, 1.85, .45]} distance={4.4} color={active ? "#ffd16a" : colour} />
    {active && <mesh position={[0, 1.88, 0]}>
      <sphereGeometry args={[.12, 18, 12]} />
      <meshBasicMaterial color="#fff1b9" />
    </mesh>}
  </group>;
}

function DestinationStation({ colour, index, destination }: { colour: string; index: number; destination: Destination }) {
  const ivory = "#edf3ea"; const navy = "#15375f"; const glass = "#75d7f4";
  return <group name={destination.buildingId}>
    <mesh castShadow receiveShadow position={[0, .12, 0]}><cylinderGeometry args={[1.02, 1.14, .24, 48]} /><meshStandardMaterial color="#d5e5d4" roughness={.74} /></mesh>
    {index === 0 && <><mesh castShadow position={[0, .62, 0]}><boxGeometry args={[1.3, .86, .8]} /><meshStandardMaterial color={ivory} roughness={.45} /></mesh><mesh castShadow position={[0, 1.18, .46]}><boxGeometry args={[1.62, .17, .34]} /><meshStandardMaterial color={colour} metalness={.18} roughness={.3} /></mesh><mesh castShadow position={[0, .43, .48]}><boxGeometry args={[.86, .24, .16]} /><meshStandardMaterial color={navy} /></mesh></>}
    {index === 1 && <><mesh castShadow position={[0, .64, 0]}><boxGeometry args={[1.84, .92, .82]} /><meshStandardMaterial color={ivory} roughness={.42} /></mesh><mesh castShadow position={[0, 1.23, 0]}><boxGeometry args={[2.08, .18, 1.04]} /><meshStandardMaterial color={colour} metalness={.18} roughness={.28} /></mesh>{[-.62, 0, .62].map((x) => <mesh key={x} castShadow position={[x, .48, .48]}><boxGeometry args={[.22, .42, .1]} /><meshStandardMaterial color={glass} emissive="#1a9cd0" emissiveIntensity={.35} /></mesh>)}</>}
    {index === 2 && <><mesh castShadow position={[0, .76, 0]}><cylinderGeometry args={[.64, .75, 1.28, 40]} /><meshStandardMaterial color={ivory} roughness={.4} /></mesh><mesh castShadow position={[0, 1.54, 0]}><cylinderGeometry args={[.11, .12, .5, 18]} /><meshStandardMaterial color={colour} metalness={.35} roughness={.22} /></mesh>{[-.68, .68].map((x) => <mesh key={x} castShadow position={[x, .46, .05]}><cylinderGeometry args={[.3, .34, .62, 28]} /><meshStandardMaterial color={navy} roughness={.4} /></mesh>)}</>}
    {index === 3 && <><mesh castShadow position={[0, .64, 0]}><boxGeometry args={[1.68, .9, .86]} /><meshStandardMaterial color={ivory} roughness={.42} /></mesh><mesh castShadow position={[0, .43, .54]}><boxGeometry args={[1.28, .32, .17]} /><meshStandardMaterial color={navy} /></mesh><mesh castShadow position={[0, 1.14, .47]}><boxGeometry args={[.54, .28, .08]} /><meshStandardMaterial color={glass} emissive="#177bb4" emissiveIntensity={.32} /></mesh></>}
    {index === 4 && <><mesh castShadow position={[0, .66, 0]}><boxGeometry args={[2.05, .9, .86]} /><meshStandardMaterial color={ivory} roughness={.45} /></mesh><mesh castShadow position={[0, 1.34, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[1.28, .56, 4]} /><meshStandardMaterial color={colour} metalness={.15} roughness={.32} /></mesh>{[-.72, -.24, .24, .72].map((x) => <mesh key={x} castShadow position={[x, .76, .47]}><boxGeometry args={[.24, .25, .06]} /><meshStandardMaterial color={glass} emissive="#187bac" emissiveIntensity={.3} /></mesh>)}</>}
    {index === 5 && <><mesh castShadow position={[0, .66, 0]}><boxGeometry args={[1.58, .94, .86]} /><meshStandardMaterial color={ivory} roughness={.42} /></mesh><mesh castShadow position={[0, 1.28, 0]}><boxGeometry args={[1.86, .18, 1.05]} /><meshStandardMaterial color={navy} metalness={.22} roughness={.26} /></mesh>{[-.38, .38].map((x) => <mesh key={x} castShadow position={[x, .54, .51]}><boxGeometry args={[.25, .48, .11]} /><meshStandardMaterial color={glass} emissive="#2198ce" emissiveIntensity={.34} /></mesh>)}</>}
    {index === 6 && <><mesh castShadow position={[-.6, .74, 0]}><cylinderGeometry args={[.2, .24, 1.35, 28]} /><meshStandardMaterial color={ivory} roughness={.42} /></mesh><mesh castShadow position={[.6, .74, 0]}><cylinderGeometry args={[.2, .24, 1.35, 28]} /><meshStandardMaterial color={ivory} roughness={.42} /></mesh><mesh castShadow position={[0, 1.3, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[.62, .14, 18, 42]} /><meshStandardMaterial color={colour} metalness={.3} roughness={.2} /></mesh><mesh position={[0, .75, .28]}><sphereGeometry args={[.18, 24, 18]} /><meshStandardMaterial color="#ffd36b" emissive="#ffc852" emissiveIntensity={.8} /></mesh></>}
    <group name={destination.signReference} position={[0, 1.72, .57]}>
      <mesh castShadow receiveShadow><boxGeometry args={[1.72, .34, .09]} /><meshStandardMaterial color="#10294f" metalness={.2} roughness={.34} /></mesh>
      <Html transform position={[0, 0, .06]} distanceFactor={7} style={{ pointerEvents: "none" }}>
        <div className="journey3dLabel"><b>{index + 1}</b><span>{journeyStages[index].title}</span></div>
      </Html>
    </group>
  </group>;
}

function SwayingTree({ position, scale, variant }: { position: Vec3; scale: number; variant: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (group.current) group.current.rotation.z = Math.sin(state.clock.elapsedTime * .45 + position[0] * .7) * .026;
  });
  return <group ref={group} position={position} scale={scale}>
    <mesh castShadow receiveShadow position={[0, .52, 0]}><cylinderGeometry args={[.105, .16, 1.04, 20]} /><meshStandardMaterial color="#76503a" roughness={.8} /></mesh>
    {variant === 0 && <><mesh castShadow receiveShadow position={[-.23, 1.25, .02]} scale={[.48, .66, .42]}><sphereGeometry args={[1, 32, 24]} /><meshStandardMaterial color="#2f8260" roughness={.78} /></mesh><mesh castShadow receiveShadow position={[.24, 1.34, -.08]} scale={[.58, .72, .48]}><sphereGeometry args={[1, 32, 24]} /><meshStandardMaterial color="#4ba56a" roughness={.77} /></mesh></>}
    {variant === 1 && <><mesh castShadow receiveShadow position={[0, 1.25, 0]} scale={[.42, .82, .36]}><sphereGeometry args={[1, 32, 24]} /><meshStandardMaterial color="#236f56" roughness={.82} /></mesh><mesh castShadow receiveShadow position={[.06, 1.78, -.02]} scale={[.3, .38, .27]}><sphereGeometry args={[1, 28, 20]} /><meshStandardMaterial color="#57a968" roughness={.8} /></mesh></>}
    {variant === 2 && <><mesh castShadow receiveShadow position={[0, 1.32, 0]} scale={[.72, .34, .54]}><sphereGeometry args={[1, 36, 22]} /><meshStandardMaterial color="#3a9360" roughness={.77} /></mesh><mesh castShadow receiveShadow position={[-.26, 1.16, .08]} scale={[.38, .32, .34]}><sphereGeometry args={[1, 28, 20]} /><meshStandardMaterial color="#63b76d" roughness={.82} /></mesh></>}
  </group>;
}

function StaticModel({ url, position = [0, 0, 0], scale = 1, rotation = [0, 0, 0] }: { url: string; position?: Vec3; scale?: number | Vec3; rotation?: Vec3 }) {
  const { scene } = useGLTF(url);
  return <Clone object={scene} position={position} scale={scale} rotation={rotation} castShadow receiveShadow />;
}

function WiseCharacter({ stage, travelling, state, onArrival }: { stage: JourneyStageIndex; travelling: boolean; state: JourneyCharacterState; onArrival: () => void }) {
  return <CharacterAvatar character="wise" stage={stage} travelling={travelling} state={state} onArrival={onArrival} />;
}

function NovaCharacter({ stage, travelling, state, onArrival }: { stage: JourneyStageIndex; travelling: boolean; state: JourneyCharacterState; onArrival: () => void }) {
  return <CharacterAvatar character="nova" stage={stage} travelling={travelling} state={state} onArrival={onArrival} />;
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
  return { asset, url, usingFallback: url === asset.fallbackPath, useFallback: () => setUrl(asset.fallbackPath) };
}

function CharacterAvatar({ stage, travelling, character, state, onArrival }: { stage: JourneyStageIndex; travelling: boolean; character: JourneyCharacter; state: JourneyCharacterState; onArrival: () => void }) {
  const { asset, url, usingFallback, useFallback } = useCharacterAsset(character);
  return <Suspense fallback={<CharacterPlaceholder character={character} stage={stage} />}>
    <JourneyAssetBoundary asset={`${asset.name}'s character model`} resetKey={url} onError={usingFallback ? undefined : useFallback} fallback={<CharacterPlaceholder character={character} stage={stage} />}>
      <LoadedCharacterAvatar asset={asset} url={url} usingFallback={usingFallback} stage={stage} travelling={travelling} character={character} state={state} onArrival={onArrival} />
    </JourneyAssetBoundary>
  </Suspense>;
}

function CharacterPlaceholder({ character, stage }: { character: JourneyCharacter; stage: JourneyStageIndex }) {
  const position = destinations[stage].interaction[character];
  return <group position={position}><CharacterPlaceholderStyle character={character} /></group>;
}

function LoadedCharacterAvatar({ asset, url, usingFallback, stage, travelling, character, state, onArrival }: { asset: (typeof journeyCharacterManifest)[JourneyCharacter]; url: string; usingFallback: boolean; stage: JourneyStageIndex; travelling: boolean; character: JourneyCharacter; state: JourneyCharacterState; onArrival: () => void }) {
  const root = useRef<THREE.Group>(null);
  const progress = useRef(1);
  const activeAction = useRef<THREE.AnimationAction | null>(null);
  const previousPoint = useRef<THREE.Vector3 | null>(null);
  const walkMotion = useRef({ pace: 0, phase: 0 });
  const arrived = useRef(false);
  const previousStage = useRef(stage);
  const route = useRef<THREE.Curve<THREE.Vector3> | null>(null);
  const travelStartAt = useRef<number | null>(null);
  const orientation = useRef(new THREE.Object3D());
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
  const [moving, setMoving] = useState(false);
  const desiredState = moving ? "walk" : travelling && arrived.current ? destinations[stage].arrival[character] : state === "walk" ? destinations[stage].arrival[character] : state;
  const clip = animationForCharacter(asset, desiredState, actions);

  useEffect(() => {
    const from = previousStage.current;
    if (from !== stage) {
      route.current = navigationRoute(from, stage, character);
      progress.current = 0;
      previousPoint.current = null;
      arrived.current = false;
    }
    previousStage.current = stage;
  }, [character, stage]);

  useEffect(() => {
    if (!travelling) {
      travelStartAt.current = null;
      setMoving(false);
    }
  }, [travelling]);

  useEffect(() => {
    const next = actions[clip] ?? Object.values(actions)[0];
    if (!next || next === activeAction.current) return;
    const previous = activeAction.current;
    next.reset().setEffectiveTimeScale(desiredState === "walk" ? 1.15 : 1).fadeIn(.24).play();
    previous?.fadeOut(.22);
    activeAction.current = next;
    return () => { next.fadeOut(.18); };
  }, [actions, clip, desiredState]);

  useFrame((frame, delta) => {
    if (travelling && travelStartAt.current === null) travelStartAt.current = frame.clock.elapsedTime + (character === "nova" ? .34 : 0);
    const released = travelling && frame.clock.elapsedTime >= (travelStartAt.current ?? 0);
    progress.current = THREE.MathUtils.damp(progress.current, released ? 1 : progress.current, released ? .78 : 3.4, delta);
    const shouldMove = released && progress.current < .996;
    if (moving !== shouldMove) setMoving(shouldMove);
    const destination = destinations[stage];
    const point = route.current?.getPointAt(progress.current) ?? new THREE.Vector3(...destination.interaction[character]);
    const nextPoint = route.current?.getPointAt(Math.min(.996, progress.current + .014)) ?? new THREE.Vector3(...destination.interaction[character]);
    const group = root.current;
    if (!group) return;
    const distance = previousPoint.current?.distanceTo(point) ?? 0;
    previousPoint.current = point.clone();
    const targetPace = shouldMove ? THREE.MathUtils.clamp(distance / Math.max(delta, .001) / .86, .72, 1.35) : 0;
    walkMotion.current.pace = THREE.MathUtils.damp(walkMotion.current.pace, targetPace, 8, delta);
    walkMotion.current.phase += delta * 7.2 * walkMotion.current.pace;
    if (desiredState === "walk") activeAction.current?.setEffectiveTimeScale(Math.max(.72, walkMotion.current.pace));
    group.position.copy(point);
    const focus = shouldMove
      ? nextPoint
      : state === "listening"
        ? new THREE.Vector3(...destination.interaction[character === "wise" ? "nova" : "wise"])
        : new THREE.Vector3(...destination.facing);
    orientation.current.position.copy(group.position);
    orientation.current.lookAt(focus.x, group.position.y, focus.z);
    group.quaternion.slerp(orientation.current.quaternion, 1 - Math.exp(-delta * 8));
    if (released && Math.abs(progress.current - 1) < .004) {
      if (!arrived.current) onArrival();
      arrived.current = true;
    } else if (!shouldMove) arrived.current = false;
  });

  return <group ref={root}>
    <group position={[0, modelPlacement.groundOffset, 0]} scale={modelPlacement.scale}>
      <primitive object={scene} rotation={[0, Math.PI, 0]} castShadow receiveShadow />
      {usingFallback && <CharacterPlaceholderStyle character={character} />}
      <CharacterMotionOverlay scene={scene} state={desiredState} moving={moving} motion={walkMotion} />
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

/** Supplements authored clips on joints the supplied Walk clips leave at rest. */
function CharacterMotionOverlay({ scene, state, moving, motion }: { scene: THREE.Object3D; state: JourneyCharacterState; moving: boolean; motion: MutableRefObject<{ pace: number; phase: number }> }) {
  const skeleton = useMemo(() => {
    const bones = new Map<string, { bone: THREE.Bone; rotation: THREE.Quaternion }>();
    scene.traverse((object) => {
      if (object instanceof THREE.Bone) bones.set(object.name, { bone: object, rotation: object.quaternion.clone() });
    });
    return bones;
  }, [scene]);

  useFrame((frame) => {
    const apply = (name: string, x = 0, y = 0, z = 0) => {
      const entry = skeleton.get(name);
      if (!entry) return;
      entry.bone.quaternion.copy(entry.rotation).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
    };

    if (moving) {
      const stride = Math.sin(motion.current.phase);
      const leftLift = Math.max(0, stride);
      const rightLift = Math.max(0, -stride);
      // Upper legs and arms are authored in the GLB Walk clip. These remaining
      // rig joints complete each stride without translating the character root.
      apply("pelvis", .018 * Math.sin(motion.current.phase * 2), 0, .022 * stride);
      apply("spine", -.028 * Math.abs(stride), 0, -.018 * stride);
      apply("shoulder.L", 0, 0, -.08 * stride);
      apply("shoulder.R", 0, 0, .08 * stride);
      apply("hip.L", .14 * stride);
      apply("hip.R", -.14 * stride);
      apply("lowerLeg.L", -.58 * leftLift);
      apply("foot.L", .36 * leftLift);
      apply("lowerLeg.R", -.58 * rightLift);
      apply("foot.R", .36 * rightLift);
      apply("neck", .012 * Math.sin(motion.current.phase * 2.2), 0, -.018 * stride);
      return;
    }

    if (state === "talking") {
      const gesture = Math.sin(frame.clock.elapsedTime * 4.2);
      apply("pelvis", .012 * Math.sin(frame.clock.elapsedTime * 1.9));
      apply("spine", -.018 + Math.sin(frame.clock.elapsedTime * 1.9) * .012);
      apply("shoulder.R", 0, 0, -.08);
      apply("shoulder.L", 0, 0, .05);
      apply("upperArm.R", -.22 - Math.max(0, gesture) * .22, 0, -.1);
      apply("foreArm.R", -.22 - Math.max(0, gesture) * .28);
      apply("upperArm.L", -.08 - Math.max(0, -gesture) * .14, 0, .06);
      return;
    }

    // Idle motion stays in the skeleton, leaving the root and grounded feet still.
    if (state === "idle") {
      apply("pelvis", .01 * Math.sin(frame.clock.elapsedTime * 1.6));
      apply("spine", -.018 + Math.sin(frame.clock.elapsedTime * 1.6) * .012);
      apply("neck", 0, 0, .012 * Math.sin(frame.clock.elapsedTime * 1.1));
    } else {
      for (const name of ["pelvis", "spine", "shoulder.L", "shoulder.R", "hip.L", "hip.R", "neck"]) apply(name);
    }
    for (const name of ["lowerLeg.L", "lowerLeg.R", "foot.L", "foot.R"]) apply(name);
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
