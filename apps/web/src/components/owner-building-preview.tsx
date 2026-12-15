"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { CityBuildingTemplate, PublicStartup } from "@imperiial/types";
import { StartupCityBuildingMesh, BUILDING_TEMPLATES } from "./startup-city-building";
import type { StartupCityBuilding } from "@/data/startup-city";

type OwnerBuildingPreviewProps = {
  template: CityBuildingTemplate;
  nameboardText: string;
  color: string;
  districtSlug: string;
  logoUrl?: string | null | undefined;
  modelUrl?: string | null | undefined;
  dimensions?: { width: number; depth: number; height: number; floors: number } | undefined;
  startupName: string;
};

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function OwnerBuildingPreview({
  template,
  nameboardText,
  color,
  districtSlug,
  logoUrl,
  modelUrl,
  dimensions,
  startupName,
}: OwnerBuildingPreviewProps) {
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve(detectWebGLSupport()).then((supported) => {
      if (active) setWebglReady(supported);
    });
    return () => {
      active = false;
    };
  }, []);

  const dims = dimensions ?? BUILDING_TEMPLATES[template];

  const previewBuilding = useMemo<StartupCityBuilding>(() => {
    const mockPublicStartup: PublicStartup = {
      id: "owner-preview",
      slug: "owner-preview",
      name: startupName || nameboardText || "Your Startup",
      tagline: "Live building customization preview",
      industry: "Technology",
      districtSlug,
      roadName: null,
      plotNumber: null,
      verified: false,
      logoUrl: logoUrl ?? null,
      coverUrl: null,
      websiteUrl: null,
      publishedAt: new Date().toISOString(),
      cityBuilding: {
        id: "owner-preview-building",
        position: [0, 0, 0],
        rotation: 0,
        scale: [1, 1, 1],
        template,
        color,
      },
    };

    return {
      id: "owner-preview-building",
      position: [0, 0, 0],
      rotation: 0,
      scale: [1, 1, 1],
      template,
      color,
      districtSlug,
      startupId: "owner-preview",
      startup: mockPublicStartup,
      infrastructure: false,
      nameboardText: nameboardText || startupName || "YOUR STARTUP",
      logoUrl: logoUrl ?? null,
      modelUrl: modelUrl ?? null,
      dimensions: dims,
    };
  }, [color, dims, districtSlug, logoUrl, modelUrl, nameboardText, startupName, template]);

  const cameraDistance = Math.max(22, Math.max(dims.width, dims.depth, dims.height) * 1.55);

  if (!webglReady) {
    return (
      <div className="portal-building-preview portal-building-preview-fallback">
        <div>
          <p className="portal-preview-badge">Preview Fallback</p>
          <h4>{nameboardText || startupName || "Your Building"}</h4>
          <p>
            Template: <strong>{template}</strong> ({dims.width}m x {dims.depth}m, {dims.height}m tall)
          </p>
          <p style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
            Accent color:
            <span
              style={{
                width: 14,
                height: 14,
                borderRadius: 4,
                backgroundColor: color,
                display: "inline-block",
                border: "1px solid rgba(255,255,255,0.25)",
              }}
            />
            <code>{color}</code>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="portal-building-preview" aria-label="Interactive 3D building customization preview">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [cameraDistance, cameraDistance * 0.72, cameraDistance], fov: 40 }}
      >
        <color attach="background" args={["#080d18"]} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[18, 32, 16]} intensity={1.35} castShadow />
        <pointLight position={[-14, 14, -12]} intensity={0.65} color={color} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
          <planeGeometry args={[48, 48]} />
          <meshStandardMaterial color="#0f1729" roughness={0.9} />
        </mesh>
        <gridHelper args={[40, 16, "#243148", "#182338"]} position={[0, 0, 0]} />
        <Suspense fallback={null}>
          <StartupCityBuildingMesh
            building={previewBuilding}
            selected={true}
            highlighted={false}
            onSelect={() => undefined}
          />
        </Suspense>
        <OrbitControls
          enablePan={false}
          minDistance={12}
          maxDistance={68}
          maxPolarAngle={Math.PI / 2.15}
          target={[0, Math.max(3, dims.height * 0.4), 0]}
        />
      </Canvas>
      <div className="portal-building-preview-caption">
        <span>Drag to orbit • Scroll to zoom</span>
        <span>
          {template} • {dims.width}m × {dims.depth}m × {dims.height}m
        </span>
      </div>
    </div>
  );
}
