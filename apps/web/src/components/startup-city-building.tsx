"use client";

import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Html, useCursor, useGLTF } from "@react-three/drei";
import { Box3, CanvasTexture, Color, Object3D, SRGBColorSpace, Vector3, type InstancedMesh, type Mesh, type Material } from "three";
import type { CityBuildingTemplate } from "@imperiial/types";
import { isSupportedModelUrl, type StartupCityBuilding } from "@/data/startup-city";

export { isSupportedModelUrl };

export const BUILDING_TEMPLATES: Record<CityBuildingTemplate, { width: number; depth: number; height: number; floors: number }> = {
  "startup-office": { width: 7, depth: 7, height: 7, floors: 3 },
  "corporate-midrise": { width: 9, depth: 8, height: 15, floors: 7 },
  "glass-skyscraper": { width: 9, depth: 9, height: 29, floors: 14 },
  "premium-hq": { width: 12, depth: 10, height: 21, floors: 10 },
  "innovation-campus": { width: 14, depth: 10, height: 9, floors: 4 },
};

class ModelErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function disposeObjectResources(root: Object3D) {
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as Material | Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach((m) => m.dispose());
    } else if (material) {
      material.dispose();
    }
  });
}

function CustomGlbBuilding({
  modelUrl,
  width,
  depth,
  height,
}: {
  modelUrl: string;
  width: number;
  depth: number;
  height: number;
}) {
  const gltf = useGLTF(modelUrl);
  const { scene, scaleFactor, offset } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.traverse((obj) => {
      if ("isMesh" in obj && obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const box = new Box3().setFromObject(cloned);
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);

    const safeX = size.x > 0.01 ? width / size.x : 1;
    const safeY = size.y > 0.01 ? height / size.y : 1;
    const safeZ = size.z > 0.01 ? depth / size.z : 1;
    const uniform = Math.min(safeX, safeY, safeZ);

    return {
      scene: cloned,
      scaleFactor: uniform,
      offset: [-center.x * uniform, -box.min.y * uniform, -center.z * uniform] as const,
    };
  }, [depth, gltf.scene, height, width]);

  useEffect(() => () => disposeObjectResources(scene), [scene]);

  return (
    <primitive
      object={scene}
      position={offset}
      scale={[scaleFactor, scaleFactor, scaleFactor]}
    />
  );
}

function WindowGrid({ width, depth, floors }: { width: number; depth: number; floors: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const columnsX = Math.max(2, Math.floor(width / 2.15));
  const columnsZ = Math.max(2, Math.floor(depth / 2.15));
  const count = floors * (columnsX + columnsZ) * 2;

  useEffect(() => {
    if (!mesh.current) return;
    const dummy = new Object3D();
    let index = 0;
    const addWindow = (x: number, y: number, z: number, rotation: number) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(0.68, 0.88, 0.08);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(index, dummy.matrix);
      const tint = index % 7 === 0
        ? new Color("#ffd99e")
        : new Color().setHSL(0.53 + ((index % 5) * 0.012), 0.56, 0.52 + ((index % 3) * 0.045));
      mesh.current?.setColorAt(index, tint);
      index += 1;
    };

    for (let floor = 0; floor < floors; floor += 1) {
      const y = 1.15 + floor * 1.78;
      for (let column = 0; column < columnsX; column += 1) {
        const x = -width / 2 + width * (column + 0.5) / columnsX;
        addWindow(x, y, depth / 2 + 0.045, 0);
        addWindow(x, y, -depth / 2 - 0.045, Math.PI);
      }
      for (let column = 0; column < columnsZ; column += 1) {
        const z = -depth / 2 + depth * (column + 0.5) / columnsZ;
        addWindow(width / 2 + 0.045, y, z, Math.PI / 2);
        addWindow(-width / 2 - 0.045, y, z, -Math.PI / 2);
      }
    }

    mesh.current.count = index;
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [columnsX, columnsZ, depth, floors, width]);

  return (
    <instancedMesh args={[undefined, undefined, count]} castShadow={false} receiveShadow={false} ref={mesh}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#5ccfe9" emissive="#104258" emissiveIntensity={0.8} metalness={0.18} roughness={0.22} />
    </instancedMesh>
  );
}

function ProceduralBuildingBody({
  template,
  width,
  depth,
  height,
  floors,
  bodyColor,
  selected,
  hovered,
}: {
  template: CityBuildingTemplate;
  width: number;
  depth: number;
  height: number;
  floors: number;
  bodyColor: string;
  selected: boolean;
  hovered: boolean;
}) {
  const windows = floors <= 3 ? floors + 1 : floors;
  const accentFrame = selected || hovered ? "#3ad8ff" : "#94b9d4";
  return (
    <>
      <mesh castShadow position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[width + 1.1, 0.4, depth + 1.1]} />
        <meshStandardMaterial color="#253447" metalness={0.45} roughness={0.62} />
      </mesh>
      <mesh castShadow position={[0, height / 2 + 0.15, 0]} receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={bodyColor} emissive={selected || hovered ? "#1686aa" : "#0b2439"} emissiveIntensity={selected || hovered ? 0.36 : 0.14} metalness={0.72} roughness={0.22} />
      </mesh>
      <mesh castShadow position={[0, height + 0.3, 0]}>
        <boxGeometry args={[width + 0.85, 0.34, depth + 0.85]} />
        <meshStandardMaterial color={accentFrame} emissive={selected ? "#00a6d6" : "#0b2940"} emissiveIntensity={selected ? 0.45 : 0.12} metalness={0.74} roughness={0.28} />
      </mesh>
      {template === "innovation-campus" && (
        <>
          <mesh castShadow position={[width / 2 + 2.2, height * 0.4, 0]} receiveShadow>
            <boxGeometry args={[4.4, height * 0.78, depth * 0.76]} />
            <meshStandardMaterial color={bodyColor} emissive="#0d2a3d" emissiveIntensity={0.14} metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0, height + 0.65, 0]}>
            <sphereGeometry args={[Math.min(width, depth) * 0.34, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#7b5cf6" emissive="#5d3fd3" emissiveIntensity={0.42} metalness={0.5} roughness={0.2} transparent opacity={0.84} />
          </mesh>
        </>
      )}
      {template === "glass-skyscraper" && (
        <mesh castShadow position={[0, height + 1.75, 0]}>
          <cylinderGeometry args={[0.14, 0.42, 2.8, 12]} />
          <meshStandardMaterial color="#a6d8f0" emissive="#1c8bb3" emissiveIntensity={0.35} metalness={0.82} roughness={0.18} />
        </mesh>
      )}
      {template === "premium-hq" && (
        <>
          <mesh castShadow position={[0, height + 1.25, 0]}>
            <boxGeometry args={[width * 0.56, 1.9, depth * 0.62]} />
            <meshStandardMaterial color="#9ad1ea" emissive="#185c82" emissiveIntensity={0.22} metalness={0.78} roughness={0.22} />
          </mesh>
          <mesh position={[0, height + 2.32, 0]}>
            <boxGeometry args={[width * 0.48, 0.14, depth * 0.52]} />
            <meshBasicMaterial color="#00d4ff" />
          </mesh>
        </>
      )}
      <WindowGrid depth={depth} floors={windows} width={width} />
    </>
  );
}

function makeNameboard(title: string, subtitle: string, color: string, logoUrl: string | null) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#081622";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = color;
  context.lineWidth = 5;
  context.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  context.fillStyle = logoUrl ? `${color}26` : "#102638";
  context.fillRect(20, 48, 64, 60);
  context.fillStyle = color;
  context.font = "700 26px Arial";
  context.textAlign = "center";
  context.fillText(title.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(), 52, 86);
  context.textAlign = "start";
  context.fillStyle = color;
  context.font = "700 15px Arial";
  context.fillText(subtitle.toUpperCase().slice(0, 38), 102, 35);
  context.fillStyle = "#eef9ff";
  context.font = "600 29px Arial";
  context.fillText(title.slice(0, 24), 102, 82);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function StartupNameboard({
  title,
  subtitle,
  color,
  logoUrl,
  depth,
}: {
  title: string;
  subtitle: string;
  color: string;
  logoUrl: string | null;
  depth: number;
}) {
  const texture = useMemo(() => makeNameboard(title, subtitle, color, logoUrl), [color, logoUrl, subtitle, title]);
  useEffect(() => {
    if (!texture) return;
    if (!logoUrl) return () => texture.dispose();
    const logo = new Image();
    logo.crossOrigin = "anonymous";
    logo.onload = () => {
      const canvas = texture.image as HTMLCanvasElement;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.fillStyle = "#081622";
      context.fillRect(20, 48, 64, 60);
      context.drawImage(logo, 21, 48, 62, 60);
      texture.needsUpdate = true;
    };
    logo.src = logoUrl;
    return () => {
      logo.src = "";
      texture.dispose();
    };
  }, [logoUrl, texture]);
  if (!texture) return null;

  return (
    <group position={[0, 2.6, depth / 2 + 0.28]}>
      <mesh position={[0, 0, -0.07]} castShadow>
        <boxGeometry args={[3.35, 1.12, 0.14]} />
        <meshStandardMaterial color="#102638" metalness={0.62} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.015]}>
        <planeGeometry args={[3.1, 0.86]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function StartupCityBuildingMesh({
  building,
  selected,
  highlighted,
  onSelect,
}: {
  building: StartupCityBuilding;
  selected: boolean;
  highlighted: boolean;
  onSelect: (building: StartupCityBuilding) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const dimensions = building.dimensions ?? BUILDING_TEMPLATES[building.template];
  const { width, depth, height, floors } = dimensions;
  useCursor(hovered);
  const bodyColor = selected ? "#82e7fa" : highlighted ? "#6dbde5" : building.color ?? "#35627b";
  const boardTitle = building.nameboardText || building.startup?.name || "";

  const fallbackBody = (
    <ProceduralBuildingBody
      bodyColor={bodyColor}
      depth={depth}
      floors={floors}
      height={height}
      hovered={hovered}
      selected={selected}
      template={building.template}
      width={width}
    />
  );

  return (
    <group
      onClick={(event) => { event.stopPropagation(); onSelect(building); }}
      onPointerOut={(event) => { event.stopPropagation(); setHovered(false); }}
      onPointerOver={(event) => { event.stopPropagation(); setHovered(true); }}
      position={building.position}
      rotation={[0, building.rotation, 0]}
      scale={building.scale}
    >
      {isSupportedModelUrl(building.modelUrl) ? (
        <ModelErrorBoundary fallback={fallbackBody}>
          <Suspense fallback={fallbackBody}>
            <CustomGlbBuilding depth={depth} height={height} modelUrl={building.modelUrl} width={width} />
          </Suspense>
        </ModelErrorBoundary>
      ) : fallbackBody}

      {boardTitle && (
        <StartupNameboard
          color={building.color ?? "#58d2ec"}
          depth={depth}
          logoUrl={building.logoUrl ?? building.startup?.logoUrl ?? null}
          subtitle={building.startup ? `${building.startup.industry} District` : `${building.districtSlug} District`}
          title={boardTitle}
        />
      )}
      {hovered && (
        <Html center distanceFactor={24} position={[0, height + 2.6, 0]} style={{ pointerEvents: "none" }}>
          <div className="startup-city-hover-label">
            {building.startup?.name ?? (building.nameboardText || "District structure")}
            <small>{building.startup?.industry ?? "No startup assigned"}</small>
          </div>
        </Html>
      )}
    </group>
  );
}
