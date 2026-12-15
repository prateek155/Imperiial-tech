"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { CanvasTexture, Object3D, SRGBColorSpace, type Group, type InstancedMesh } from "three";
import type { PublicCityAppearance, PublicCityPlot, PublicCityRoad } from "@imperiial/types";
import type { StartupCityDistrictLayout } from "@/data/startup-city";

function drawRoundedRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.quadraticCurveTo(x + w, y, x + w, y + r);
  context.lineTo(x + w, y + h - r);
  context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  context.lineTo(x + r, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function makeDistrictTexture(name: string, industry: string, accent: string, cityTitle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 196;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.clearRect(0, 0, canvas.width, canvas.height);
  drawRoundedRect(context, 8, 8, canvas.width - 16, canvas.height - 16, 26);
  context.fillStyle = "rgba(9, 19, 34, 0.94)";
  context.fill();
  context.strokeStyle = accent;
  context.lineWidth = 5;
  context.stroke();

  context.fillStyle = accent;
  drawRoundedRect(context, 28, 36, 18, 124, 9);
  context.fill();

  context.fillStyle = accent;
  context.font = "700 22px Arial";
  context.fillText(industry.toUpperCase(), 66, 62);

  context.fillStyle = "#f4f8ff";
  context.font = "700 44px Arial";
  context.fillText(name.replace(/ District$/i, " District").slice(0, 22), 66, 118);

  context.fillStyle = "#9ec0da";
  context.font = "600 18px Arial";
  context.fillText(cityTitle.toUpperCase().slice(0, 34), 66, 158);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function DistrictSign({ district, cityTitle }: { district: StartupCityDistrictLayout; cityTitle: string }) {
  const texture = useMemo(
    () => makeDistrictTexture(district.name, district.industry, district.color, cityTitle),
    [cityTitle, district.color, district.industry, district.name],
  );
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;

  return (
    <group position={[district.center[0], 0, district.center[1]]}>
      <mesh castShadow position={[0, 5.2, 0]}>
        <cylinderGeometry args={[0.14, 0.22, 10.4, 8]} />
        <meshStandardMaterial color="#3c6479" metalness={0.62} roughness={0.38} />
      </mesh>
      <mesh castShadow position={[0, 11.4, 0]}>
        <boxGeometry args={[8.4, 2.55, 0.24]} />
        <meshStandardMaterial color="#0b1726" metalness={0.5} roughness={0.32} />
      </mesh>
      <mesh position={[0, 11.4, 0.14]}>
        <planeGeometry args={[8.1, 2.35]} />
        <meshBasicMaterial map={texture} toneMapped={false} transparent />
      </mesh>
      <mesh position={[0, 11.4, -0.14]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[8.1, 2.35]} />
        <meshBasicMaterial map={texture} toneMapped={false} transparent />
      </mesh>
    </group>
  );
}

function makeBannerTexture(heading: string, subheading: string, accent: string, bg = "#0b1728") {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.fillStyle = bg;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = accent;
  context.lineWidth = 6;
  context.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  context.fillStyle = "#f4f8ff";
  context.textAlign = "center";
  context.font = "800 68px Arial";
  context.fillText(heading.slice(0, 28), canvas.width / 2, 118);

  context.fillStyle = accent;
  context.font = "700 32px Arial";
  context.fillText(subheading.slice(0, 44), canvas.width / 2, 184);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function makeMottoTexture(lines: string[], accent: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.fillStyle = "#0e1929";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = accent;
  context.lineWidth = 5;
  context.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  context.fillStyle = "#eef6ff";
  context.font = "700 34px Arial";
  lines.forEach((line, idx) => {
    context.fillText(line, 44, 62 + idx * 46);
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function CityEntranceGate({ landmarkTitle, welcomeBanner, accentColor }: { landmarkTitle: string; welcomeBanner: string; accentColor: string }) {
  const gateTexture = useMemo(
    () => makeBannerTexture(landmarkTitle || "IMPERIIAL.TECH — STARTUP HUB CITY", welcomeBanner || "A VIRTUAL BUSINESS METROPOLIS", accentColor),
    [accentColor, landmarkTitle, welcomeBanner],
  );
  const leftWallTexture = useMemo(() => makeMottoTexture(["IMPERIIAL", "STARTUP HUB", "GATEWAY SECTOR"], accentColor), [accentColor]);
  const rightWallTexture = useMemo(() => makeMottoTexture(["Explore", "Build", "Grow", "Collaborate"], "#8be7ff"), []);

  useEffect(() => () => {
    gateTexture?.dispose();
    leftWallTexture?.dispose();
    rightWallTexture?.dispose();
  }, [gateTexture, leftWallTexture, rightWallTexture]);

  return (
    <group position={[0, 0, 43.2]}>
      {/* Left & Right Stone Perimeter Walls */}
      <mesh castShadow position={[-33.5, 2.0, 0]} receiveShadow>
        <boxGeometry args={[43, 4.0, 1.4]} />
        <meshStandardMaterial color="#3c4759" roughness={0.82} metalness={0.18} />
      </mesh>
      <mesh castShadow position={[33.5, 2.0, 0]} receiveShadow>
        <boxGeometry args={[43, 4.0, 1.4]} />
        <meshStandardMaterial color="#3c4759" roughness={0.82} metalness={0.18} />
      </mesh>
      <mesh position={[-33.5, 4.08, 0]}>
        <boxGeometry args={[43.4, 0.22, 1.65]} />
        <meshStandardMaterial color="#677790" metalness={0.35} roughness={0.5} />
      </mesh>
      <mesh position={[33.5, 4.08, 0]}>
        <boxGeometry args={[43.4, 0.22, 1.65]} />
        <meshStandardMaterial color="#677790" metalness={0.35} roughness={0.5} />
      </mesh>

      {/* Wall Illuminated Panels */}
      {leftWallTexture && (
        <mesh position={[-21, 2.1, 0.74]}>
          <planeGeometry args={[7.2, 3.0]} />
          <meshBasicMaterial map={leftWallTexture} toneMapped={false} />
        </mesh>
      )}
      {rightWallTexture && (
        <mesh position={[21, 2.1, 0.74]}>
          <planeGeometry args={[7.2, 3.0]} />
          <meshBasicMaterial map={rightWallTexture} toneMapped={false} />
        </mesh>
      )}

      {/* Twin Entry Pylons */}
      {[-11.2, 11.2].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh castShadow position={[0, 3.9, 0]}>
            <boxGeometry args={[2.9, 7.8, 2.4]} />
            <meshStandardMaterial color="#27364c" metalness={0.52} roughness={0.36} />
          </mesh>
          <mesh position={[0, 4.2, 1.24]}>
            <boxGeometry args={[0.95, 4.8, 0.08]} />
            <meshBasicMaterial color="#1f67e6" />
          </mesh>
          <mesh position={[0, 7.85, 0]}>
            <boxGeometry args={[3.2, 0.28, 2.7]} />
            <meshBasicMaterial color={accentColor} />
          </mesh>
        </group>
      ))}

      {/* Overhead Gate Arch Header */}
      <mesh castShadow position={[0, 6.75, 0]}>
        <boxGeometry args={[21.5, 2.4, 1.9]} />
        <meshStandardMaterial color="#121e31" metalness={0.62} roughness={0.28} />
      </mesh>
      {gateTexture && (
        <>
          <mesh position={[0, 6.75, 0.98]}>
            <planeGeometry args={[20.2, 2.08]} />
            <meshBasicMaterial map={gateTexture} toneMapped={false} />
          </mesh>
          <mesh position={[0, 6.75, -0.98]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[20.2, 2.08]} />
            <meshBasicMaterial map={gateTexture} toneMapped={false} />
          </mesh>
        </>
      )}

      {/* Security Toll Booths & Barriers */}
      {[-5.2, 0, 5.2].map((bx) => (
        <mesh castShadow key={bx} position={[bx, 1.15, 0.5]}>
          <boxGeometry args={[1.1, 2.3, 1.7]} />
          <meshStandardMaterial color="#31455e" metalness={0.45} roughness={0.4} />
        </mesh>
      ))}
      {[-2.6, 2.6].map((barX) => (
        <mesh key={barX} position={[barX, 1.05, 0.65]}>
          <boxGeometry args={[3.8, 0.12, 0.12]} />
          <meshBasicMaterial color="#ff5e57" />
        </mesh>
      ))}

      {/* Zebra Crosswalk Stripes inside Entry Boulevard */}
      {Array.from({ length: 7 }, (_, i) => -6 + i * 2).map((cx) => (
        <mesh key={cx} position={[cx, 0.055, -4.6]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.95, 2.8]} />
          <meshBasicMaterial color="#e5edf7" transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function CentralRoundaboutFountain({ accentColor, lowQuality }: { accentColor: string; lowQuality: boolean }) {
  const spiralRef = useRef<Group>(null);
  const ringRef = useRef<Group>(null);

  useFrame((_, delta) => {
    if (lowQuality) return;
    if (spiralRef.current) {
      spiralRef.current.rotation.y += delta * 0.48;
    }
    if (ringRef.current) {
      ringRef.current.rotation.y -= delta * 0.32;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Roundabout Boulevard Apron */}
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <cylinderGeometry args={[12.8, 12.8, 0.09, 48]} />
        <meshStandardMaterial color="#1f2938" roughness={0.88} />
      </mesh>
      {/* Lane Ring Marking */}
      <mesh position={[0, 0.068, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.4, 10.62, 48]} />
        <meshBasicMaterial color="#b4cae0" transparent opacity={0.45} />
      </mesh>
      {/* Inner Manicured Lawn Island */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[8.5, 8.8, 0.24, 48]} />
        <meshStandardMaterial color="#2b6f47" roughness={0.86} />
      </mesh>
      {/* Outer Fountain Curb */}
      <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[5.4, 0.42, 12, 48]} />
        <meshStandardMaterial color="#9cb2c9" metalness={0.32} roughness={0.48} />
      </mesh>
      {/* Glowing Water Pool */}
      <mesh position={[0, 0.32, 0]}>
        <cylinderGeometry args={[5.15, 5.15, 0.24, 40]} />
        <meshStandardMaterial color="#0c6494" emissive={accentColor} emissiveIntensity={0.48} metalness={0.25} roughness={0.18} />
      </mesh>
      {/* Luminous Spiral Sculpture */}
      <group ref={spiralRef} position={[0, 0.55, 0]}>
        <mesh position={[0, 1.85, 0]}>
          <torusGeometry args={[2.1, 0.16, 12, 36]} />
          <meshBasicMaterial color="#70ebff" />
        </mesh>
        <mesh position={[0, 2.35, 0]} rotation={[Math.PI / 3, 0.4, 0]}>
          <torusGeometry args={[1.65, 0.13, 12, 32]} />
          <meshBasicMaterial color={accentColor} />
        </mesh>
        <mesh position={[0, 2.8, 0]} rotation={[-Math.PI / 3, -0.5, 0.3]}>
          <torusGeometry args={[1.2, 0.11, 10, 28]} />
          <meshBasicMaterial color="#b6f6ff" />
        </mesh>
      </group>
      <group ref={ringRef} position={[0, 0.48, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[5.55, 5.85, 48]} />
          <meshBasicMaterial color={accentColor} transparent opacity={0.62} />
        </mesh>
      </group>
    </group>
  );
}

function ImperiialHqComplex({ accentColor, landmarkScene }: { accentColor: string; landmarkScene: Object3D }) {
  const hqTexture = useMemo(() => makeBannerTexture("IMPERIIAL.TECH", "HEADQUARTERS", accentColor, "#081220"), [accentColor]);
  useEffect(() => () => hqTexture?.dispose(), [hqTexture]);

  return (
    <group position={[0, 0, -37.2]}>
      {/* Podium */}
      <mesh castShadow position={[0, 1.1, 0]} receiveShadow>
        <boxGeometry args={[20.5, 2.2, 10.5]} />
        <meshStandardMaterial color="#213148" metalness={0.55} roughness={0.34} />
      </mesh>
      {/* Center Curved Spine Tower */}
      <mesh castShadow position={[0, 13.5, 0]} receiveShadow>
        <cylinderGeometry args={[3.8, 4.4, 24.5, 24]} />
        <meshStandardMaterial color="#2f6699" emissive="#10365a" emissiveIntensity={0.28} metalness={0.78} roughness={0.18} />
      </mesh>
      {/* Flanking Twin Towers */}
      {[-5.6, 5.6].map((x, idx) => (
        <group key={x} position={[x, 0, 0.6]}>
          <mesh castShadow position={[0, idx === 0 ? 10.5 : 9.4, 0]} receiveShadow>
            <boxGeometry args={[5.2, idx === 0 ? 19 : 16.8, 6.2]} />
            <meshStandardMaterial color="#285785" emissive="#0d2c4a" emissiveIntensity={0.22} metalness={0.76} roughness={0.22} />
          </mesh>
          <mesh position={[0, idx === 0 ? 20.1 : 17.9, 0]}>
            <boxGeometry args={[5.45, 0.28, 6.45]} />
            <meshBasicMaterial color={accentColor} />
          </mesh>
        </group>
      ))}
      {/* Crown Spire */}
      <mesh castShadow position={[0, 27.6, 0]}>
        <coneGeometry args={[2.1, 4.2, 16]} />
        <meshStandardMaterial color="#96d7f5" emissive={accentColor} emissiveIntensity={0.38} metalness={0.82} roughness={0.18} />
      </mesh>
      {hqTexture && (
        <mesh position={[0, 17.8, 4.15]}>
          <planeGeometry args={[9.4, 2.35]} />
          <meshBasicMaterial map={hqTexture} toneMapped={false} />
        </mesh>
      )}
      {/* Preserved Imperiial City Landmark GLB anchored on HQ Forecourt */}
      <primitive object={landmarkScene} position={[0, 2.22, 4.1]} scale={[0.42, 0.42, 0.42]} />
    </group>
  );
}

function ImperiialAirship({ accentColor, lowQuality }: { accentColor: string; lowQuality: boolean }) {
  const shipRef = useRef<Group>(null);
  const blimpTexture = useMemo(() => makeBannerTexture("Imperiial.tech", "Startup Hub", accentColor, "#252969"), [accentColor]);
  useEffect(() => () => blimpTexture?.dispose(), [blimpTexture]);

  useFrame(({ clock }) => {
    if (lowQuality || !shipRef.current) return;
    const t = clock.getElapsedTime() * 0.14;
    shipRef.current.position.x = Math.cos(t) * 44;
    shipRef.current.position.z = Math.sin(t) * 26 - 8;
    shipRef.current.rotation.y = -t;
  });

  if (lowQuality) return null;

  return (
    <group ref={shipRef} position={[34, 33, -18]}>
      <mesh scale={[2.4, 0.85, 0.92]}>
        <sphereGeometry args={[2.5, 20, 14]} />
        <meshStandardMaterial color="#3c448f" metalness={0.42} roughness={0.35} />
      </mesh>
      <mesh position={[0, -2.15, 0]}>
        <boxGeometry args={[2.4, 0.7, 1.1]} />
        <meshStandardMaterial color="#19283f" metalness={0.5} roughness={0.3} />
      </mesh>
      {blimpTexture && (
        <mesh position={[0, 0, 2.32]}>
          <planeGeometry args={[5.8, 1.45]} />
          <meshBasicMaterial map={blimpTexture} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function ParkTrees({ districts, lowQuality }: { districts: StartupCityDistrictLayout[]; lowQuality: boolean }) {
  const trunk = useRef<InstancedMesh>(null);
  const foliage = useRef<InstancedMesh>(null);
  const blossom = useRef<InstancedMesh>(null);

  const treePositions = useMemo(() => {
    const base = districts.flatMap((district) => {
      const [x, z] = district.center;
      return [[x - 6.2, z - 3.6], [x + 6.2, z - 3.6], [x - 6.2, z + 3.6], [x + 6.2, z + 3.6]] as const;
    });
    const avenueTrees: Array<readonly [number, number]> = [
      [-9.4, 33], [9.4, 33], [-9.4, 24], [9.4, 24], [-9.4, 15], [9.4, 15],
      [-9.4, -15], [9.4, -15], [-9.4, -24], [9.4, -24], [-9.4, -31], [9.4, -31],
      [-56, 36], [-48, 36], [48, 36], [56, 36],
    ];
    return [...base, ...avenueTrees];
  }, [districts]);

  useEffect(() => {
    const filtered = treePositions.filter((_, index) => !lowQuality || index % 2 === 0);
    const dummy = new Object3D();
    let greenIdx = 0;
    let pinkIdx = 0;

    filtered.forEach(([x, z], idx) => {
      dummy.position.set(x, 1.25, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunk.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, 3.65, z);
      dummy.scale.set(1.32, 1.65 + ((idx % 2) * 0.3), 1.32);
      dummy.updateMatrix();
      if (idx % 4 === 1) {
        blossom.current?.setMatrixAt(pinkIdx, dummy.matrix);
        pinkIdx += 1;
      } else {
        foliage.current?.setMatrixAt(greenIdx, dummy.matrix);
        greenIdx += 1;
      }
    });

    if (trunk.current) {
      trunk.current.count = filtered.length;
      trunk.current.instanceMatrix.needsUpdate = true;
      trunk.current.computeBoundingSphere();
    }
    if (foliage.current) {
      foliage.current.count = greenIdx;
      foliage.current.instanceMatrix.needsUpdate = true;
      foliage.current.computeBoundingSphere();
    }
    if (blossom.current) {
      blossom.current.count = pinkIdx;
      blossom.current.instanceMatrix.needsUpdate = true;
      blossom.current.computeBoundingSphere();
    }
  }, [lowQuality, treePositions]);

  const total = lowQuality ? Math.ceil(treePositions.length / 2) : treePositions.length;
  return (
    <>
      <instancedMesh args={[undefined, undefined, total]} castShadow ref={trunk}>
        <cylinderGeometry args={[0.18, 0.3, 2.5, 6]} />
        <meshStandardMaterial color="#574a42" roughness={0.9} />
      </instancedMesh>
      <instancedMesh args={[undefined, undefined, total]} castShadow ref={foliage}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#2f854d" roughness={0.82} />
      </instancedMesh>
      <instancedMesh args={[undefined, undefined, total]} castShadow ref={blossom}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#df7aaa" emissive="#4d1834" emissiveIntensity={0.14} roughness={0.78} />
      </instancedMesh>
    </>
  );
}

function StreetLights() {
  const pole = useRef<InstancedMesh>(null);
  const bulb = useRef<InstancedMesh>(null);
  const points = useMemo<Array<readonly [number, number]>>(() => [
    [-7.6, 36], [7.6, 36], [-7.6, 26], [7.6, 26], [-7.6, 16], [7.6, 16],
    [-7.6, -16], [7.6, -16], [-7.6, -26], [7.6, -26], [-7.6, -34], [7.6, -34],
    [-28, 3.6], [28, 3.6], [-28, -3.6], [28, -3.6], [-45, 3.6], [45, 3.6],
  ], []);

  useEffect(() => {
    const dummy = new Object3D();
    points.forEach(([x, z], index) => {
      dummy.position.set(x, 2.2, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pole.current?.setMatrixAt(index, dummy.matrix);
      dummy.position.set(x, 4.45, z);
      dummy.updateMatrix();
      bulb.current?.setMatrixAt(index, dummy.matrix);
    });
    if (pole.current) {
      pole.current.count = points.length;
      pole.current.instanceMatrix.needsUpdate = true;
      pole.current.computeBoundingSphere();
    }
    if (bulb.current) {
      bulb.current.count = points.length;
      bulb.current.instanceMatrix.needsUpdate = true;
      bulb.current.computeBoundingSphere();
    }
  }, [points]);

  return (
    <>
      <instancedMesh args={[undefined, undefined, points.length]} castShadow ref={pole}>
        <cylinderGeometry args={[0.09, 0.14, 4.4, 6]} />
        <meshStandardMaterial color="#617890" metalness={0.68} roughness={0.34} />
      </instancedMesh>
      <instancedMesh args={[undefined, undefined, points.length]} ref={bulb}>
        <sphereGeometry args={[0.24, 8, 8]} />
        <meshBasicMaterial color="#9aefff" />
      </instancedMesh>
    </>
  );
}

function makeRoadTexture(label: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) return null;
  drawRoundedRect(context, 4, 4, canvas.width - 8, canvas.height - 8, 18);
  context.fillStyle = "#0b1a2d";
  context.fill();
  context.strokeStyle = "#2db2df";
  context.lineWidth = 4;
  context.stroke();
  context.fillStyle = "#eaf6ff";
  context.textAlign = "center";
  context.font = "700 38px Arial";
  context.fillText(label.slice(0, 26), 256, 78);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function RoadSign({ road }: { road: PublicCityRoad }) {
  const texture = useMemo(() => makeRoadTexture(road.displayName), [road.displayName]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;

  const isHorizontal = Math.abs(road.rotation % Math.PI) < 0.4;
  return (
    <group position={[road.posX, 0, road.posZ]} rotation={[0, isHorizontal ? 0 : Math.PI / 2, 0]}>
      <mesh castShadow position={[0, 1.85, road.width / 2 + 0.7]}>
        <cylinderGeometry args={[0.09, 0.11, 3.7, 6]} />
        <meshStandardMaterial color="#4e6a82" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh castShadow position={[0, 3.85, road.width / 2 + 0.7]}>
        <boxGeometry args={[5.4, 1.35, 0.18]} />
        <meshStandardMaterial color="#0b1a2d" />
      </mesh>
      <mesh position={[0, 3.85, road.width / 2 + 0.8]}>
        <planeGeometry args={[5.15, 1.18]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function CityRoads({ roads }: { roads: PublicCityRoad[] }) {
  return (
    <group>
      {roads.map((road) => (
        <group key={road.id}>
          {/* Raised Sidewalk Verge */}
          <mesh position={[road.posX, 0.005, road.posZ]} receiveShadow rotation={[0, road.rotation, 0]}>
            <boxGeometry args={[road.length + 1.2, 0.08, road.width + 2.4]} />
            <meshStandardMaterial color="#556173" roughness={0.85} />
          </mesh>
          {/* Crisp Asphalt Surface */}
          <mesh position={[road.posX, 0.02, road.posZ]} receiveShadow rotation={[0, road.rotation, 0]}>
            <boxGeometry args={[road.length, 0.1, road.width]} />
            <meshStandardMaterial color="#1f2938" roughness={0.88} />
          </mesh>
          {/* Center Divider Line */}
          <mesh position={[road.posX, 0.078, road.posZ]} rotation={[0, road.rotation, 0]}>
            <boxGeometry args={[road.length - 2, 0.01, 0.24]} />
            <meshBasicMaterial color="#e7cf7a" transparent opacity={0.72} />
          </mesh>
          <RoadSign road={road} />
        </group>
      ))}
    </group>
  );
}

function makePlotLabelTexture(plot: PublicCityPlot) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const isAvailable = plot.status === "AVAILABLE";
  context.fillStyle = isAvailable ? "rgba(17, 52, 34, 0.72)" : "rgba(11, 22, 36, 0.76)";
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = "#f4f8ff";
  context.textAlign = "center";
  context.font = "800 50px Arial";
  context.fillText(`Plot ${plot.plotNumber}`, 256, 76);

  context.fillStyle = isAvailable ? "#ffeb8a" : "#7adcf5";
  context.font = "700 28px Arial";
  context.fillText(
    isAvailable ? `AVAILABLE • ${plot.area} m²` : `${plot.status.replace("_", " ")} • ${plot.area} m²`,
    256,
    136,
  );

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function PlotPad({ plot }: { plot: PublicCityPlot }) {
  const labelTexture = useMemo(() => makePlotLabelTexture(plot), [plot]);
  useEffect(() => () => labelTexture?.dispose(), [labelTexture]);

  const isAvailable = plot.status === "AVAILABLE";
  const borderColor = isAvailable ? "#ffd972" : plot.status === "PENDING_APPROVAL" ? "#00d4ff" : "#5e7c94";
  const lawnColor = isAvailable ? "#328c52" : plot.status === "PENDING_APPROVAL" ? "#205966" : "#1f3245";

  return (
    <group position={[plot.posX, 0.04, plot.posZ]} rotation={[0, plot.rotation, 0]}>
      <mesh receiveShadow>
        <boxGeometry args={[plot.width, 0.14, plot.depth]} />
        <meshStandardMaterial color={lawnColor} emissive={isAvailable ? "#1b5930" : "#000000"} emissiveIntensity={isAvailable ? 0.25 : 0} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.min(plot.width, plot.depth) * 0.45, Math.min(plot.width, plot.depth) * 0.49, 4]} />
        <meshBasicMaterial color={borderColor} transparent opacity={isAvailable ? 0.85 : 0.45} />
      </mesh>
      {labelTexture && !plot.assignedStartupId && (
        <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[Math.min(plot.width * 0.78, 8.6), Math.min(plot.depth * 0.46, 3.6)]} />
          <meshBasicMaterial map={labelTexture} toneMapped={false} transparent />
        </mesh>
      )}
    </group>
  );
}

function CityPlotPads({ plots }: { plots: PublicCityPlot[] }) {
  return (
    <group>
      {plots.map((plot) => (
        <PlotPad key={plot.id} plot={plot} />
      ))}
    </group>
  );
}

export function StartupCityEnvironment({
  districts,
  roads,
  plots,
  appearance,
  lowQuality,
}: {
  districts: StartupCityDistrictLayout[];
  roads: PublicCityRoad[];
  plots: PublicCityPlot[];
  appearance: PublicCityAppearance;
  lowQuality: boolean;
}) {
  const accentColor = appearance.accentColor || "#00d4ff";
  const { scene: landmarkScene } = useGLTF("/models/imperiial-city-landmark.glb");

  return (
    <group>
      {/* City Base Ground */}
      <mesh position={[0, -0.5, 0]} receiveShadow>
        <boxGeometry args={[148, 0.75, 108]} />
        <meshStandardMaterial color="#254839" roughness={0.92} />
      </mesh>
      {/* Inner City Urban Pavement Deck */}
      <mesh position={[0, -0.09, 0]} receiveShadow>
        <boxGeometry args={[128, 0.16, 86]} />
        <meshStandardMaterial color="#253647" roughness={0.86} />
      </mesh>

      {/* Main North-South Innovation Avenue Boulevard */}
      <mesh position={[0, 0.012, 2]} receiveShadow>
        <boxGeometry args={[15.5, 0.08, 88]} />
        <meshStandardMaterial color="#1f2938" roughness={0.88} />
      </mesh>
      {Array.from({ length: 14 }, (_, i) => -32 + i * 5.2).map((dz) => (
        <mesh key={dz} position={[0, 0.06, dz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.25, 2.2]} />
          <meshBasicMaterial color="#e7cf7a" transparent opacity={0.78} />
        </mesh>
      ))}

      {/* Grand City Landmarks */}
      <CityEntranceGate
        accentColor={accentColor}
        landmarkTitle={appearance.landmarkTitle}
        welcomeBanner={appearance.welcomeBanner}
      />
      <CentralRoundaboutFountain accentColor={accentColor} lowQuality={lowQuality} />
      <ImperiialHqComplex accentColor={accentColor} landmarkScene={landmarkScene} />
      <ImperiialAirship accentColor={accentColor} lowQuality={lowQuality} />

      {/* Dynamic Database Roads, Plots & Districts */}
      <CityRoads roads={roads} />
      <CityPlotPads plots={plots} />
      <StreetLights />
      <ParkTrees districts={districts} lowQuality={lowQuality} />
      {districts.map((district) => (
        <DistrictSign cityTitle={appearance.landmarkTitle} district={district} key={district.slug} />
      ))}
    </group>
  );
}

useGLTF.preload("/models/imperiial-city-landmark.glb");
