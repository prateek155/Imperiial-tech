"use client";

import { Component, Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, useCursor, useProgress } from "@react-three/drei";
import { Vector3 } from "three";
import { BUILDING_TEMPLATES, StartupCityBuildingMesh } from "@/components/startup-city-building";
import { StartupCityEnvironment } from "@/components/startup-city-environment";
import type { StartupCityBuilding, StartupCitySceneData } from "@/data/startup-city";

type Props = {
  sceneData: StartupCitySceneData;
  selectedStartupId: string | null;
  selectedBuildingId: string | null;
  selectedDistrict: string | null;
  matchingStartupIds: string[];
  lowQuality?: boolean;
  onBuildingSelect: (building: StartupCityBuilding) => void;
  onDistrictSelect: (district: string) => void;
  onResetSelection: () => void;
  onFallback: () => void;
};

type BoundaryState = { failed: boolean };

class SceneErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function LoadingCity() {
  const { progress } = useProgress();
  return <Html center><div className="startup-city-loading"><span /> Loading city assets… {Math.round(progress)}%</div></Html>;
}

function HoverableDistrict({
  district,
  selected,
  onSelect,
}: {
  district: StartupCitySceneData["districts"][number];
  selected: boolean;
  onSelect: (slug: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  return <group
    onClick={(event) => { event.stopPropagation(); onSelect(district.slug); }}
    onPointerDown={(event) => event.stopPropagation()}
    onPointerOut={(event) => { event.stopPropagation(); setHovered(false); }}
    onPointerOver={(event) => { event.stopPropagation(); setHovered(true); }}
    position={[district.center[0], 0.22, district.center[1]]}
  >
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[15.6, 16.2, 64]} />
      <meshBasicMaterial color={district.color} transparent opacity={selected ? 0.78 : 0.3} />
    </mesh>
    <mesh position={[0, 8.3, 0]}>
      <boxGeometry args={[district.size[0], 16, district.size[1]]} />
      <meshBasicMaterial color={district.color} transparent opacity={0.001} depthWrite={false} />
    </mesh>
  </group>;
}

function CameraRig({
  controls,
  focusTarget,
  resetVersion,
  cancelledRef,
}: {
  controls: RefObject<ComponentRef<typeof OrbitControls> | null>;
  focusTarget: readonly [number, number, number] | null;
  resetVersion: number;
  cancelledRef: RefObject<boolean>;
}) {
  const { camera } = useThree();
  const animating = useRef(false);
  const initial = useRef(true);
  const focusKey = focusTarget?.join(",") ?? "overview";

  useEffect(() => {
    if (initial.current) {
      initial.current = false;
      return;
    }
    cancelledRef.current = false;
    animating.current = true;
  }, [cancelledRef, focusKey, resetVersion]);

  useFrame((_, delta) => {
    if (cancelledRef.current) {
      animating.current = false;
      return;
    }
    if (!animating.current || !controls.current) return;
    const focus = focusTarget ? new Vector3(...focusTarget) : new Vector3(0, 0, 0);
    const cameraOffset = focusTarget ? new Vector3(27, 24, 34) : new Vector3(92, 76, 108);
    const desiredPosition = focus.clone().add(cameraOffset);
    const easing = 1 - Math.exp(-4.2 * delta);
    controls.current.target.lerp(focus, easing);
    camera.position.lerp(desiredPosition, easing);
    controls.current.update();
    if (camera.position.distanceTo(desiredPosition) < 0.18 && controls.current.target.distanceTo(focus) < 0.08) {
      camera.position.copy(desiredPosition);
      controls.current.target.copy(focus);
      animating.current = false;
    }
  });

  return null;
}

function StartupCityWorld({
  props,
  lowQuality,
  controls,
  focusTarget,
  resetVersion,
}: {
  props: Props;
  lowQuality: boolean;
  controls: RefObject<ComponentRef<typeof OrbitControls> | null>;
  focusTarget: readonly [number, number, number] | null;
  resetVersion: number;
}) {
  const matching = useMemo(() => new Set(props.matchingStartupIds), [props.matchingStartupIds]);
  const cancelledRef = useRef(false);
  const appearance = props.sceneData.appearance;

  return <>
    <color attach="background" args={[appearance.skyColor]} />
    <fog attach="fog" args={[appearance.fogColor, 115, 245]} />
    <ambientLight intensity={appearance.ambientIntensity} />
    <hemisphereLight args={["#b9e8f7", "#17232a", 1.05]} />
    <directionalLight
      castShadow={!lowQuality}
      intensity={2.2}
      position={[-48, 88, 42]}
      shadow-bias={-0.00035}
      shadow-camera-bottom={-82}
      shadow-camera-far={220}
      shadow-camera-left={-82}
      shadow-camera-right={82}
      shadow-camera-top={82}
      shadow-mapSize-height={lowQuality ? 512 : 1024}
      shadow-mapSize-width={lowQuality ? 512 : 1024}
    />
    <pointLight color={appearance.accentColor} intensity={38} distance={70} position={[0, 13, 0]} />
    <Suspense fallback={<LoadingCity />}>
      <StartupCityEnvironment
        appearance={appearance}
        districts={props.sceneData.districts}
        lowQuality={lowQuality}
        plots={props.sceneData.plots}
        roads={props.sceneData.roads}
      />
      {props.sceneData.districts.map((district) => <HoverableDistrict
        district={district}
        key={district.slug}
        onSelect={props.onDistrictSelect}
        selected={district.slug === props.selectedDistrict}
      />)}
      {props.sceneData.buildings.map((building) => {
        const startupBuilding = !building.infrastructure && building.startupId !== null;
        const selected = building.id === props.selectedBuildingId || (startupBuilding && building.startupId === props.selectedStartupId);
        const highlighted = startupBuilding && matching.has(building.startupId ?? "");
        return <StartupCityBuildingMesh
          building={building}
          highlighted={highlighted}
          key={building.id}
          onSelect={props.onBuildingSelect}
          selected={selected}
        />;
      })}
    </Suspense>
    <OrbitControls
      autoRotate={false}
      dampingFactor={0.085}
      enableDamping
      enablePan
      enableRotate
      enableZoom
      maxDistance={165}
      maxPolarAngle={Math.PI / 2.04}
      minDistance={24}
      minPolarAngle={Math.PI / 8}
      onStart={() => { cancelledRef.current = true; }}
      ref={controls}
      rotateSpeed={0.62}
      screenSpacePanning
      target={[0, 0, 0]}
      zoomSpeed={0.7}
    />
    <CameraRig cancelledRef={cancelledRef} controls={controls} focusTarget={focusTarget} resetVersion={resetVersion} />
  </>;
}

function WebGLFallback({ onFallback }: { onFallback: () => void }) {
  return <div className="startup-city-webgl-fallback" role="status"><strong>3D city is unavailable on this device.</strong><span>Use the lightweight district map or startup list.</span><button onClick={onFallback} type="button">Switch to 2D map</button></div>;
}

function prefersLowQuality(lowQuality: boolean | undefined) {
  if (typeof window === "undefined") return Boolean(lowQuality);
  const connection = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return Boolean(lowQuality)
    || window.matchMedia("(max-width: 680px)").matches
    || (connection !== undefined && connection < 4)
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function StartupCity3D(props: Props) {
  const [detectedLowQuality] = useState(() => prefersLowQuality(props.lowQuality));
  const [resetVersion, setResetVersion] = useState(0);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const selectedStartupBuilding = props.sceneData.buildings.find((building) => building.startupId === props.selectedStartupId);
  const selectedBuilding = props.sceneData.buildings.find((building) => building.id === props.selectedBuildingId);
  const selectedDistrict = props.sceneData.districts.find((district) => district.slug === props.selectedDistrict);
  const focusBuilding = selectedBuilding ?? selectedStartupBuilding;
  const focusTarget = focusBuilding
    ? [focusBuilding.position[0], BUILDING_TEMPLATES[focusBuilding.template].height * focusBuilding.scale[1] * 0.55, focusBuilding.position[2]] as const
    : selectedDistrict ? [selectedDistrict.center[0], 0, selectedDistrict.center[1]] as const : null;

  function resetCamera() {
    props.onResetSelection();
    setResetVersion((version) => version + 1);
  }

  return (
    <div className={`startup-city-viewport${detectedLowQuality ? " is-low-quality" : ""}`}>
      <div className="startup-city-canvas-heading"><span><i /> LIVE CITY SCENE</span><small>{detectedLowQuality ? "Performance mode" : "Interactive · 3D"}</small></div>
      <SceneErrorBoundary fallback={<WebGLFallback onFallback={props.onFallback} />}>
        <Canvas
          camera={{ position: [92, 76, 108], fov: 36, near: 0.1, far: 260 }}
          dpr={detectedLowQuality ? 1 : [1, 1.45]}
          fallback={<WebGLFallback onFallback={props.onFallback} />}
          gl={{ alpha: false, antialias: !detectedLowQuality, powerPreference: "low-power" }}
          shadows={!detectedLowQuality}
          style={{ touchAction: "none" }}
        >
          <StartupCityWorld
            controls={controls}
            focusTarget={focusTarget}
            lowQuality={detectedLowQuality}
            props={props}
            resetVersion={resetVersion}
          />
        </Canvas>
      </SceneErrorBoundary>
      <div className="startup-city-controls">
        <span className="startup-city-control-hint">Drag to orbit · scroll to zoom · right-drag to pan</span>
        <button onClick={resetCamera} type="button">Reset view</button>
        <button onClick={props.onFallback} type="button">2D map</button>
      </div>
      <div className="startup-city-footnote">
        {props.sceneData.appearance.welcomeBanner || "City structures are ready for database-backed startup allocations."}
      </div>
    </div>
  );
}
