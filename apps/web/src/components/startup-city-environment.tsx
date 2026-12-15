"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { CanvasTexture, Object3D, SRGBColorSpace, type InstancedMesh } from "three";
import type { PublicCityAppearance, PublicCityPlot, PublicCityRoad } from "@imperiial/types";
import type { StartupCityDistrictLayout } from "@/data/startup-city";

function makeDistrictTexture(name: string, industry: string, accent: string, cityTitle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 180;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#081622";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = accent;
  context.lineWidth = 5;
  context.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  context.fillStyle = accent;
  context.font = "700 20px Arial";
  context.fillText(industry.toUpperCase(), 30, 52);
  context.fillStyle = "#eef8ff";
  context.font = "600 39px Arial";
  context.fillText(name.toUpperCase().replace(" DISTRICT", ""), 30, 112);
  context.fillStyle = "#80a5b8";
  context.font = "500 16px Arial";
  context.fillText(cityTitle.toUpperCase().slice(0, 34), 30, 152);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function DistrictSign({ district, cityTitle }: { district: StartupCityDistrictLayout; cityTitle: string }) {
  const texture = useMemo(() => makeDistrictTexture(district.name, district.industry, district.color, cityTitle), [cityTitle, district]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;

  return (
    <group position={[district.center[0], 0, district.center[1]]}>
      <mesh castShadow position={[0, 2.25, 0]}>
        <cylinderGeometry args={[0.16, 0.22, 4.4, 8]} />
        <meshStandardMaterial color="#3c6479" metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh castShadow position={[0, 4.45, 0]}>
        <boxGeometry args={[7.8, 2.25, 0.22]} />
        <meshStandardMaterial color="#102536" metalness={0.48} roughness={0.35} />
      </mesh>
      <mesh position={[0, 4.45, 0.125]}>
        <planeGeometry args={[7.45, 1.95]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function ParkTrees({ districts, lowQuality }: { districts: StartupCityDistrictLayout[]; lowQuality: boolean }) {
  const trunk = useRef<InstancedMesh>(null);
  const foliage = useRef<InstancedMesh>(null);
  const treePositions = useMemo(() => districts.flatMap((district) => {
    const [x, z] = district.center;
    return [[x - 4.8, z - 3.1], [x + 4.8, z - 3.1], [x - 4.8, z + 3.1], [x + 4.8, z + 3.1]] as const;
  }), [districts]);

  useEffect(() => {
    const count = lowQuality ? Math.ceil(treePositions.length / 2) : treePositions.length;
    const dummy = new Object3D();
    const treeIndices = treePositions.filter((_, index) => !lowQuality || index % 2 === 0);
    treeIndices.forEach(([x, z], index) => {
      dummy.position.set(x, 1.25, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunk.current?.setMatrixAt(index, dummy.matrix);
      dummy.position.set(x, 3.8, z);
      dummy.scale.set(1.3, 1.75 + ((index % 2) * 0.35), 1.3);
      dummy.updateMatrix();
      foliage.current?.setMatrixAt(index, dummy.matrix);
    });
    if (trunk.current) {
      trunk.current.count = count;
      trunk.current.instanceMatrix.needsUpdate = true;
      trunk.current.computeBoundingSphere();
    }
    if (foliage.current) {
      foliage.current.count = count;
      foliage.current.instanceMatrix.needsUpdate = true;
      foliage.current.computeBoundingSphere();
    }
  }, [lowQuality, treePositions]);

  const count = lowQuality ? Math.ceil(treePositions.length / 2) : treePositions.length;
  return <>
    <instancedMesh args={[undefined, undefined, count]} castShadow ref={trunk}>
      <cylinderGeometry args={[0.18, 0.3, 2.5, 6]} />
      <meshStandardMaterial color="#485d57" roughness={0.9} />
    </instancedMesh>
    <instancedMesh args={[undefined, undefined, count]} castShadow ref={foliage}>
      <dodecahedronGeometry args={[1, 1]} />
      <meshStandardMaterial color="#245b52" roughness={0.88} />
    </instancedMesh>
  </>;
}

function StreetLights() {
  const poles = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const locations = useMemo(() => [
    ...[-49, -35, -7, 7, 35, 49].flatMap((x) => [[x, -3.7], [x, 3.7]] as const),
    ...[-29, -12, 12, 29].flatMap((z) => [[-24.7, z], [24.7, z]] as const),
  ], []);

  useEffect(() => {
    const dummy = new Object3D();
    locations.forEach(([x, z], index) => {
      dummy.position.set(x, 3.1, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.current?.setMatrixAt(index, dummy.matrix);
      dummy.position.set(x, 6.1, z);
      dummy.updateMatrix();
      heads.current?.setMatrixAt(index, dummy.matrix);
    });
    if (poles.current) poles.current.instanceMatrix.needsUpdate = true;
    if (heads.current) heads.current.instanceMatrix.needsUpdate = true;
  }, [locations]);

  return <>
    <instancedMesh args={[undefined, undefined, locations.length]} castShadow ref={poles}>
      <cylinderGeometry args={[0.09, 0.13, 6.2, 6]} />
      <meshStandardMaterial color="#506a78" metalness={0.68} roughness={0.38} />
    </instancedMesh>
    <instancedMesh args={[undefined, undefined, locations.length]} castShadow ref={heads}>
      <boxGeometry args={[0.65, 0.12, 0.42]} />
      <meshStandardMaterial color="#d8f5f7" emissive="#73cadd" emissiveIntensity={0.65} roughness={0.38} />
    </instancedMesh>
  </>;
}

function makeRoadSignTexture(label: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#0b1e2e";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#48b6d4";
  context.lineWidth = 4;
  context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  context.fillStyle = "#dff6ff";
  context.font = "700 32px Arial";
  context.textAlign = "center";
  context.fillText(label.toUpperCase().slice(0, 26), canvas.width / 2, 60);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function RoadSign({ road }: { road: PublicCityRoad }) {
  const texture = useMemo(() => makeRoadSignTexture(road.displayName), [road.displayName]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <group position={[road.posX, 2.2, road.posZ]} rotation={[0, road.rotation, 0]}>
      <mesh position={[0, -0.9, 0]}>
        <cylinderGeometry args={[0.09, 0.12, 2.2, 6]} />
        <meshStandardMaterial color="#48687a" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[4.2, 0.85, 0.14]} />
        <meshStandardMaterial color="#102536" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.25, 0.08]}>
        <planeGeometry args={[4, 0.72]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function CityRoads({ roads }: { roads: readonly PublicCityRoad[] }) {
  const blocks = roads.length > 0
    ? roads.map((road) => ({
        id: road.id,
        position: [road.posX, -0.11, road.posZ] as const,
        size: [road.length, 0.12, road.width] as const,
        rotation: road.rotation,
      }))
    : [
        { id: "r1", position: [0, -0.13, 0] as const, size: [130, 0.12, 6.4] as const, rotation: 0 },
        { id: "r2", position: [-21, -0.12, 0] as const, size: [6.2, 0.13, 84] as const, rotation: 0 },
        { id: "r3", position: [21, -0.12, 0] as const, size: [6.2, 0.13, 84] as const, rotation: 0 },
      ];
  const sidewalks = [
    ...[-4.2, 4.2].map((z) => ({ position: [0, -0.035, z] as const, size: [130, 0.13, 1.1] as const })),
    ...[-25.1, -16.9, 16.9, 25.1].map((x) => ({ position: [x, -0.035, 0] as const, size: [1.05, 0.13, 84] as const })),
  ];
  return <>
    {blocks.map((road) => <mesh key={road.id} position={road.position} rotation={[0, road.rotation, 0]} receiveShadow>
      <boxGeometry args={road.size} />
      <meshStandardMaterial color="#17242d" roughness={0.92} />
    </mesh>)}
    {roads.map((road) => <RoadSign key={`sign-${road.id}`} road={road} />)}
    {sidewalks.map((walk, index) => <mesh key={`walk-${index}`} position={walk.position} receiveShadow>
      <boxGeometry args={walk.size} />
      <meshStandardMaterial color="#53616a" roughness={0.85} />
    </mesh>)}
    {[-49, -35, -7, 7, 35, 49].map((x) => <mesh key={`east-mark-${x}`} position={[x, -0.04, 0]}>
      <boxGeometry args={[0.22, 0.025, 2.5]} />
      <meshStandardMaterial color="#92a8af" emissive="#132a31" />
    </mesh>)}
    {[-21, 21].flatMap((x) => [-29, -12, 12, 29].map((z) => <mesh key={`north-mark-${x}-${z}`} position={[x, -0.04, z]}>
      <boxGeometry args={[2.5, 0.025, 0.22]} />
      <meshStandardMaterial color="#92a8af" emissive="#132a31" />
    </mesh>))}
  </>;
}

function CityPlotPads({ plots }: { plots: readonly PublicCityPlot[] }) {
  return <>
    {plots.map((plot) => {
      const color = plot.status === "OCCUPIED"
        ? "#48b6d4"
        : plot.status === "RESERVED" || plot.status === "PENDING_APPROVAL"
          ? "#e4b762"
          : "#2e5f58";
      return (
        <mesh key={plot.id} position={[plot.posX, 0.21, plot.posZ]} rotation={[0, plot.rotation, 0]}>
          <boxGeometry args={[plot.width, 0.04, plot.depth]} />
          <meshStandardMaterial color={color} transparent opacity={plot.status === "OCCUPIED" ? 0.35 : 0.22} />
        </mesh>
      );
    })}
  </>;
}

export function StartupCityEnvironment({
  districts,
  roads = [],
  plots = [],
  appearance,
  lowQuality,
}: {
  districts: StartupCityDistrictLayout[];
  roads?: readonly PublicCityRoad[];
  plots?: readonly PublicCityPlot[];
  appearance?: PublicCityAppearance;
  lowQuality: boolean;
}) {
  const landmarkTitle = appearance?.landmarkTitle ?? "IMPERIIAL STARTUP CITY";
  const accentColor = appearance?.accentColor ?? "#4dc6df";
  const landmark = useGLTF("/models/imperiial-city-landmark.glb");
  const landmarkScene = useMemo(() => {
    const clone = landmark.scene.clone(true);
    clone.traverse((object) => {
      if ("isMesh" in object && object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return clone;
  }, [landmark.scene]);

  return <group>
    <mesh position={[0, -0.5, 0]} receiveShadow>
      <boxGeometry args={[132, 0.7, 88]} />
      <meshStandardMaterial color="#1b2e39" roughness={0.92} />
    </mesh>
    {districts.map((district) => <group key={district.slug}>
      <mesh position={[district.center[0], -0.07, district.center[1]]} receiveShadow>
        <boxGeometry args={[district.size[0], 0.12, district.size[1]]} />
        <meshStandardMaterial color="#142936" roughness={0.88} />
      </mesh>
      <mesh position={[district.center[0], 0.05, district.center[1]]}>
        <boxGeometry args={[district.size[0], 0.11, district.size[1]]} />
        <meshStandardMaterial color="#1d3541" roughness={0.94} />
      </mesh>
      <mesh position={[district.center[0], 0.13, district.center[1]]}>
        <boxGeometry args={[district.size[0] - 1.2, 0.05, district.size[1] - 1.2]} />
        <meshStandardMaterial color="#203a43" roughness={0.96} />
      </mesh>
      <mesh position={[district.center[0], 0.19, district.center[1]]}>
        <boxGeometry args={[district.size[0] - 0.8, 0.09, 0.17]} />
        <meshStandardMaterial color={district.color} emissive={district.color} emissiveIntensity={0.28} />
      </mesh>
      <mesh position={[district.center[0], 0.19, district.center[1]]}>
        <boxGeometry args={[0.17, 0.09, district.size[1] - 0.8]} />
        <meshStandardMaterial color={district.color} emissive={district.color} emissiveIntensity={0.28} />
      </mesh>
      <mesh position={[district.center[0], 0.18, district.center[1]]}>
        <cylinderGeometry args={[5.3, 5.3, 0.2, 40]} />
        <meshStandardMaterial color="#29534d" roughness={0.9} />
      </mesh>
      <mesh position={[district.center[0], 0.31, district.center[1]]}>
        <cylinderGeometry args={[1.35, 1.35, 0.1, 28]} />
        <meshStandardMaterial color="#597c7d" metalness={0.4} roughness={0.46} />
      </mesh>
      <DistrictSign cityTitle={landmarkTitle} district={district} />
    </group>)}
    <CityRoads roads={roads} />
    <CityPlotPads plots={plots} />
    <StreetLights />
    <ParkTrees districts={districts} lowQuality={lowQuality} />
    <primitive object={landmarkScene} position={[0, 0.15, 0]} scale={[0.68, 0.68, 0.68]} />
    <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[8.2, 8.45, 64]} />
      <meshBasicMaterial color={accentColor} transparent opacity={0.55} />
    </mesh>
  </group>;
}

useGLTF.preload("/models/imperiial-city-landmark.glb");
