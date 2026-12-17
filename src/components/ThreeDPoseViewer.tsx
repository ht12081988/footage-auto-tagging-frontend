"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import * as THREE from "three";

interface ThreeDPoseViewerProps {
    poses: any[];
    currentTime: number;
    duration?: number;
    isPlaying?: boolean;
    onTogglePlay?: () => void;
    onSeek?: (time: number) => void;
    selectedTrackId?: number | null;
    onSelectTrackId?: (trackId: number) => void;
}

// 70 Joint Bones for Three.js
const SAM3D_BONES: [number, number][] = [
    // Spine & Torso
    [0, 1], [0, 2], [0, 3], [3, 6], [6, 9], [9, 12], [12, 15],
    // Left Leg
    [1, 4], [4, 7], [7, 10],
    // Right Leg
    [2, 5], [5, 8], [8, 11],
    // Left Arm
    [9, 13], [13, 16], [16, 18], [18, 20],
    // Right Arm
    [9, 14], [14, 17], [17, 19], [19, 21],
    // Head Features
    [15, 64], [64, 65], [64, 66], [65, 67], [66, 68], [15, 69],
    // Left Hand
    [20, 22], [22, 23], [23, 24], [24, 25], [25, 26],
    [22, 27], [27, 28], [28, 29], [29, 30],
    [22, 31], [31, 32], [32, 33], [33, 34],
    [22, 35], [35, 36], [36, 37], [37, 38],
    [22, 39], [39, 40], [40, 41], [41, 42],
    // Right Hand
    [21, 43], [43, 44], [44, 45], [45, 46], [46, 47],
    [43, 48], [48, 49], [49, 50], [50, 51],
    [43, 52], [52, 53], [53, 54], [54, 55],
    [43, 56], [56, 57], [57, 58], [58, 59],
    [43, 60], [60, 61], [61, 62], [62, 63]
];

export default function ThreeDPoseViewer({
    poses,
    currentTime,
    duration = 14,
    isPlaying = false,
    onTogglePlay,
    onSeek,
    selectedTrackId,
    onSelectTrackId
}: ThreeDPoseViewerProps) {
    const rootContainerRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const skeletonGroupRef = useRef<THREE.Group | null>(null);
    const meshGroupRef = useRef<THREE.Group | null>(null);

    const [viewMode, setViewMode] = useState<"skeleton" | "mesh" | "both">("both");
    const [autoRotate, setAutoRotate] = useState(false);
    const [showAngleHUD, setShowAngleHUD] = useState(true);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Fullscreen Toggle Handler
    const toggleFullscreen = () => {
        if (!rootContainerRef.current) return;
        if (!document.fullscreenElement) {
            rootContainerRef.current.requestFullscreen().catch(err => {
                console.error("Error entering fullscreen:", err);
            });
        } else {
            document.exitFullscreen().catch(err => {
                console.error("Error exiting fullscreen:", err);
            });
        }
    };

    // Fullscreen change listener
    useEffect(() => {
        const handleFullscreenChange = () => {
            const active = !!document.fullscreenElement;
            setIsFullscreen(active);
            setTimeout(() => {
                if (containerRef.current && rendererRef.current && cameraRef.current) {
                    const w = containerRef.current.clientWidth;
                    const h = containerRef.current.clientHeight;
                    cameraRef.current.aspect = w / h;
                    cameraRef.current.updateProjectionMatrix();
                    rendererRef.current.setSize(w, h);
                }
            }, 100);
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            if (e.key === "f" || e.key === "F") {
                toggleFullscreen();
            }
        };

        document.addEventListener("fullscreenchange", handleFullscreenChange);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    // Available tracks
    const availableTracks = useMemo(() => Array.from(new Set(poses.map(p => p.track_id))), [poses]);
    const activeTrack = selectedTrackId ?? (availableTracks[0] ?? null);

    // Interpolate active pose matching currentTime
    const currentPose = useMemo(() => {
        if (!poses || poses.length === 0) return null;
        const trackPoses = poses.filter(p => activeTrack === null || p.track_id === activeTrack);
        if (trackPoses.length === 0) return poses[0];

        trackPoses.sort((a, b) => a.timestamp_sec - b.timestamp_sec);

        let p0: any = null;
        let p1: any = null;

        for (let i = 0; i < trackPoses.length; i++) {
            if (trackPoses[i].timestamp_sec <= currentTime) {
                p0 = trackPoses[i];
            }
            if (trackPoses[i].timestamp_sec >= currentTime && !p1) {
                p1 = trackPoses[i];
            }
        }

        if (p0 && p1 && p0 !== p1) {
            const dt = p1.timestamp_sec - p0.timestamp_sec;
            if (dt <= 2.5 && currentTime >= p0.timestamp_sec - 0.5 && currentTime <= p1.timestamp_sec + 0.5) {
                const t = Math.max(0, Math.min(1, (currentTime - p0.timestamp_sec) / Math.max(dt, 0.001)));
                
                // Interpolate 3D keypoints
                const k0 = p0.keypoints_3d || [];
                const k1 = p1.keypoints_3d || [];
                const interpKps3d = k0.map((pt0: [number, number, number, number], idx: number) => {
                    const pt1 = k1[idx];
                    if (!pt0 || !pt1) return pt0 || pt1;
                    return [
                        pt0[0] + (pt1[0] - pt0[0]) * t,
                        pt0[1] + (pt1[1] - pt0[1]) * t,
                        pt0[2] + (pt1[2] - pt0[2]) * t,
                        pt0[3] ?? 0.9,
                    ];
                });

                // Interpolate mesh vertices
                const v0 = p0.mesh_vertices || [];
                const v1 = p1.mesh_vertices || [];
                const interpVerts = v0.map((pt0: [number, number, number], idx: number) => {
                    const pt1 = v1[idx];
                    if (!pt0 || !pt1) return pt0 || pt1;
                    return [
                        pt0[0] + (pt1[0] - pt0[0]) * t,
                        pt0[1] + (pt1[1] - pt0[1]) * t,
                        pt0[2] + (pt1[2] - pt0[2]) * t,
                    ];
                });

                // Smoothly blend joint angles
                const ja0 = p0.joint_angles || {};
                const ja1 = p1.joint_angles || ja0;
                const blendAngles = {
                    torso_angle_deg: Math.round(((1 - t) * (ja0.torso_angle_deg ?? 0) + t * (ja1.torso_angle_deg ?? 0)) * 10) / 10,
                    left_knee_flexion_deg: Math.round(((1 - t) * (ja0.left_knee_flexion_deg ?? 0) + t * (ja1.left_knee_flexion_deg ?? 0)) * 10) / 10,
                    right_knee_flexion_deg: Math.round(((1 - t) * (ja0.right_knee_flexion_deg ?? 0) + t * (ja1.right_knee_flexion_deg ?? 0)) * 10) / 10,
                    left_elbow_angle_deg: Math.round(((1 - t) * (ja0.left_elbow_angle_deg ?? 0) + t * (ja1.left_elbow_angle_deg ?? 0)) * 10) / 10,
                    right_elbow_angle_deg: Math.round(((1 - t) * (ja0.right_elbow_angle_deg ?? 0) + t * (ja1.right_elbow_angle_deg ?? 0)) * 10) / 10,
                    camera_distance_m: Math.round(((1 - t) * (ja0.camera_distance_m ?? 2.5) + t * (ja1.camera_distance_m ?? 2.5)) * 100) / 100,
                    posture: t > 0.5 ? (ja1.posture || ja0.posture) : ja0.posture
                };

                return {
                    ...p0,
                    keypoints_3d: interpKps3d,
                    mesh_vertices: interpVerts,
                    joint_angles: blendAngles,
                };
            }
        }

        const target = p0 || p1;
        if (target && Math.abs(target.timestamp_sec - currentTime) <= 1.2) {
            return target;
        }
        return trackPoses[0];
    }, [poses, currentTime, activeTrack]);

    const jointAngles = currentPose?.joint_angles || {};

    // 1. Initialize Three.js Scene
    useEffect(() => {
        if (!containerRef.current) return;
        const width = containerRef.current.clientWidth;
        const height = containerRef.current.clientHeight || 480;

        // Scene
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x070b14);
        sceneRef.current = scene;

        // Camera - Default angled 3D isometric perspective
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
        camera.position.set(1.4, 0.65, 2.3);
        camera.lookAt(0, 0, 0);
        cameraRef.current = camera;

        // Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(width, height);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        containerRef.current.appendChild(renderer.domElement);
        rendererRef.current = renderer;

        // Grid Floor
        const grid = new THREE.GridHelper(4, 20, 0x00E5FF, 0x132038);
        grid.position.y = -1.0;
        scene.add(grid);

        // Ambient & Directional Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
        scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0x00E5FF, 1.8);
        dirLight.position.set(3, 5, 4);
        scene.add(dirLight);

        const backLight = new THREE.DirectionalLight(0x7C3AED, 1.2);
        backLight.position.set(-3, 3, -4);
        scene.add(backLight);

        // Skeleton & Mesh Container Groups
        const skeletonGroup = new THREE.Group();
        const meshGroup = new THREE.Group();
        scene.add(skeletonGroup);
        scene.add(meshGroup);
        skeletonGroupRef.current = skeletonGroup;
        meshGroupRef.current = meshGroup;

        // Mouse Orbit Controls
        let isDragging = false;
        let prevMouseX = 0;
        let prevMouseY = 0;
        let rotY = Math.PI / 5;
        let rotX = 0.22;
        let zoom = 2.8;

        const updateCamPos = () => {
            camera.position.x = zoom * Math.sin(rotY) * Math.cos(rotX);
            camera.position.y = zoom * Math.sin(rotX) + 0.15;
            camera.position.z = zoom * Math.cos(rotY) * Math.cos(rotX);
            camera.lookAt(0, 0, 0);
        };
        updateCamPos();

        const handleMouseDown = (e: MouseEvent) => {
            isDragging = true;
            prevMouseX = e.clientX;
            prevMouseY = e.clientY;
        };

        const handleMouseMove = (e: MouseEvent) => {
            if (!isDragging) return;
            const deltaX = e.clientX - prevMouseX;
            const deltaY = e.clientY - prevMouseY;
            prevMouseX = e.clientX;
            prevMouseY = e.clientY;

            rotY += deltaX * 0.01;
            rotX = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, rotX + deltaY * 0.01));
            updateCamPos();
        };

        const handleMouseUp = () => {
            isDragging = false;
        };

        const handleWheel = (e: WheelEvent) => {
            e.preventDefault();
            zoom = Math.max(1.0, Math.min(6.0, zoom + e.deltaY * 0.003));
            updateCamPos();
        };

        const domElem = renderer.domElement;
        domElem.addEventListener("mousedown", handleMouseDown);
        window.addEventListener("mousemove", handleMouseMove);
        window.addEventListener("mouseup", handleMouseUp);
        domElem.addEventListener("wheel", handleWheel, { passive: false });

        // Animation Loop
        let animationFrameId: number;
        const animate = () => {
            animationFrameId = requestAnimationFrame(animate);
            if (autoRotate && !isDragging) {
                rotY += 0.008;
                updateCamPos();
            }
            renderer.render(scene, camera);
        };
        animate();

        // Resize handler
        const handleResize = () => {
            if (!containerRef.current) return;
            const w = containerRef.current.clientWidth;
            const h = containerRef.current.clientHeight || 480;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        };
        window.addEventListener("resize", handleResize);

        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener("resize", handleResize);
            domElem.removeEventListener("mousedown", handleMouseDown);
            window.removeEventListener("mousemove", handleMouseMove);
            window.removeEventListener("mouseup", handleMouseUp);
            domElem.removeEventListener("wheel", handleWheel);
            renderer.dispose();
            if (containerRef.current && domElem.parentElement === containerRef.current) {
                containerRef.current.removeChild(domElem);
            }
        };
    }, []);

    // 2. Update 3D Skeleton & Volumetric Mesh on Pose change
    useEffect(() => {
        if (!skeletonGroupRef.current || !meshGroupRef.current || !currentPose) return;

        const skeletonGroup = skeletonGroupRef.current;
        const meshGroup = meshGroupRef.current;

        // Clear existing children
        while (skeletonGroup.children.length > 0) {
            const obj = skeletonGroup.children[0];
            skeletonGroup.remove(obj);
        }
        while (meshGroup.children.length > 0) {
            const obj = meshGroup.children[0];
            meshGroup.remove(obj);
        }

        const kps3d: [number, number, number, number][] = currentPose.keypoints_3d || [];
        if (kps3d.length < 20) return;

        // Build 3D Joint positions in local space
        const jointPositions: THREE.Vector3[] = kps3d.map(kp => new THREE.Vector3(kp[0], kp[1], kp[2]));

        // Render Joints & Sleek 3D Bone Rig
        if (viewMode === "skeleton" || viewMode === "both") {
            const sphereGeo = new THREE.SphereGeometry(0.022, 16, 16);
            const handSphereGeo = new THREE.SphereGeometry(0.012, 8, 8);
            const bodyMat = new THREE.MeshStandardMaterial({ 
                color: 0x00E5FF, 
                emissive: 0x00A3C4, 
                roughness: 0.15, 
                metalness: 0.4 
            });
            const handMat = new THREE.MeshStandardMaterial({ 
                color: 0xFFA726, 
                emissive: 0xDD6B20, 
                roughness: 0.2 
            });

            jointPositions.forEach((pos, idx) => {
                const isHand = idx >= 22 && idx <= 63;
                const mesh = new THREE.Mesh(isHand ? handSphereGeo : sphereGeo, isHand ? handMat : bodyMat);
                mesh.position.copy(pos);
                skeletonGroup.add(mesh);
            });

            // Smooth high-tech connecting bones
            const boneMat = new THREE.LineBasicMaterial({ color: 0x00E5FF, linewidth: 2 });
            const handBoneMat = new THREE.LineBasicMaterial({ color: 0xFDBA74, linewidth: 1 });

            SAM3D_BONES.forEach(([j1, j2]) => {
                const p1 = jointPositions[j1];
                const p2 = jointPositions[j2];
                if (!p1 || !p2) return;

                const isHand = (j1 >= 22 && j1 <= 63) || (j2 >= 22 && j2 <= 63);
                const lineGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
                const line = new THREE.Line(lineGeo, isHand ? handBoneMat : boneMat);
                skeletonGroup.add(line);
            });
        }

        // Render Smooth Continuous 3D Digital Twin Mesh
        if (viewMode === "mesh" || viewMode === "both") {
            const rawMeshVerts: [number, number, number][] = currentPose.mesh_vertices || [];
            const faces: number[][] = currentPose.mesh_faces || [];

            if (faces.length > 0) {
                const vertPool: THREE.Vector3[] = rawMeshVerts.length > 0
                    ? rawMeshVerts.map(v => new THREE.Vector3(v[0], v[1], v[2]))
                    : jointPositions;

                const meshGeo = new THREE.BufferGeometry();
                const positions: number[] = [];

                faces.forEach(face => {
                    const p0 = vertPool[face[0]];
                    const p1 = vertPool[face[1]];
                    const p2 = vertPool[face[2]];
                    if (p0 && p1 && p2) {
                        positions.push(p0.x, p0.y, p0.z);
                        positions.push(p1.x, p1.y, p1.z);
                        positions.push(p2.x, p2.y, p2.z);
                    }
                });

                if (positions.length > 0) {
                    meshGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
                    meshGeo.computeVertexNormals();

                    // Smooth Cybernetic Digital Twin Material
                    const surfaceMat = new THREE.MeshStandardMaterial({
                        color: 0x00E5FF,
                        emissive: 0x003344,
                        transparent: true,
                        opacity: 0.45,
                        side: THREE.DoubleSide,
                        wireframe: false,
                        roughness: 0.2,
                        metalness: 0.5
                    });

                    meshGroup.add(new THREE.Mesh(meshGeo, surfaceMat));
                }
            }
        }
    }, [currentPose, viewMode]);

    const setCameraPreset = (preset: "iso" | "front" | "side" | "top") => {
        if (!cameraRef.current) return;
        const cam = cameraRef.current;
        if (preset === "iso") {
            cam.position.set(1.4, 0.65, 2.3);
        } else if (preset === "front") {
            cam.position.set(0, 0.15, 2.8);
        } else if (preset === "side") {
            cam.position.set(2.8, 0.15, 0);
        } else if (preset === "top") {
            cam.position.set(0, 3.2, 0.1);
        }
        cam.lookAt(0, 0, 0);
    };

    const handleResetCamera = () => {
        setCameraPreset("iso");
    };

    const formatSec = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = (sec % 60).toFixed(1);
        return `${m.toString().padStart(2, "0")}:${s.padStart(4, "0")}`;
    };

    // Calculate knee flexion status color
    const getKneeStatus = (deg: number) => {
        if (deg < 90) return { label: "Deep Flexion", color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" };
        if (deg < 135) return { label: "Mid Squat", color: "text-[#00E5FF] bg-[#00E5FF]/10 border-[#00E5FF]/30" };
        return { label: "Extended", color: "text-sky-300 bg-sky-500/10 border-sky-500/30" };
    };

    return (
        <div 
            ref={rootContainerRef}
            className={`relative w-full overflow-hidden border border-outline-variant/30 bg-[#070B14] shadow-2xl flex flex-col transition-all duration-300 ${
                isFullscreen 
                    ? "fixed inset-0 z-[9999] w-screen h-screen rounded-none" 
                    : "h-[520px] rounded-xl"
            }`}
        >
            {/* 3D WebGL Canvas Layer */}
            <div className="relative flex-1 w-full h-full">
                <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

                {/* ── TOP HEADER OVERLAY (HUD) ── */}
                <div className="absolute top-3 left-3 right-3 flex items-start justify-between pointer-events-none gap-2">
                    {/* Activity Status Card */}
                    <div className="pointer-events-auto bg-[#0B1326]/85 backdrop-blur-md px-3 py-2 rounded-lg border border-[#00E5FF]/30 shadow-lg flex items-center gap-3">
                        <div className="flex items-center gap-2">
                            <span className="relative flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E5FF] opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00E5FF]"></span>
                            </span>
                            <div>
                                <div className="text-[10px] text-on-surface-variant/80 uppercase font-bold tracking-widest leading-none">
                                    3D Human Motion
                                </div>
                                <div className="text-xs font-bold text-white mt-0.5 flex items-center gap-1.5">
                                    <span>Track #{activeTrack ?? 0}</span>
                                    <span className="text-[#00E5FF]">•</span>
                                    <span className="text-[#00E5FF] uppercase font-mono">{jointAngles.posture || "Active"}</span>
                                </div>
                            </div>
                        </div>

                        {availableTracks.length > 1 && (
                            <div className="flex items-center gap-1 pl-2 border-l border-white/10">
                                {availableTracks.map(tId => (
                                    <button
                                        key={`track-btn-${tId}`}
                                        onClick={() => onSelectTrackId?.(tId)}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all ${
                                            activeTrack === tId
                                                ? "bg-[#00E5FF] text-[#070B14]"
                                                : "bg-surface-variant/40 text-on-surface hover:bg-surface-variant"
                                        }`}
                                    >
                                        #{tId}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* View Controls */}
                    <div className="pointer-events-auto flex items-center gap-1.5">
                        <div className="flex items-center gap-1 bg-[#0B1326]/85 backdrop-blur-md p-1 rounded-lg border border-outline-variant/20 text-[10px]">
                            <button
                                onClick={() => setViewMode("both")}
                                className={`px-2 py-1 rounded font-bold transition-all ${
                                    viewMode === "both" ? "bg-[#00E5FF] text-[#070B14]" : "text-on-surface-variant hover:text-white"
                                }`}
                            >
                                Mesh + Rig
                            </button>
                            <button
                                onClick={() => setViewMode("mesh")}
                                className={`px-2 py-1 rounded font-bold transition-all ${
                                    viewMode === "mesh" ? "bg-[#00E5FF] text-[#070B14]" : "text-on-surface-variant hover:text-white"
                                }`}
                            >
                                Mesh
                            </button>
                            <button
                                onClick={() => setViewMode("skeleton")}
                                className={`px-2 py-1 rounded font-bold transition-all ${
                                    viewMode === "skeleton" ? "bg-[#00E5FF] text-[#070B14]" : "text-on-surface-variant hover:text-white"
                                }`}
                            >
                                70kps Rig
                            </button>
                        </div>

                        <button
                            onClick={() => setShowAngleHUD(!showAngleHUD)}
                            className={`p-1.5 rounded-lg border backdrop-blur-md transition-all text-xs flex items-center justify-center ${
                                showAngleHUD ? "bg-[#00E5FF]/20 text-[#00E5FF] border-[#00E5FF]/40" : "bg-[#0B1326]/85 text-on-surface-variant hover:text-white border-outline-variant/20"
                            }`}
                            title="Toggle Angle HUD Overlay"
                        >
                            <span className="material-symbols-outlined text-[16px]">speed</span>
                        </button>

                        <button
                            onClick={toggleFullscreen}
                            className={`p-1.5 rounded-lg border backdrop-blur-md transition-all text-xs flex items-center justify-center ${
                                isFullscreen ? "bg-[#00E5FF]/20 text-[#00E5FF] border-[#00E5FF]/40" : "bg-[#0B1326]/85 text-on-surface-variant hover:text-white border-outline-variant/20"
                            }`}
                            title={isFullscreen ? "Exit Fullscreen (Esc or F)" : "Fullscreen Mode (F)"}
                        >
                            <span className="material-symbols-outlined text-[16px]">
                                {isFullscreen ? "fullscreen_exit" : "fullscreen"}
                            </span>
                        </button>
                    </div>
                </div>

                {/* ── ON-PLAYER FLOATING ANGLE HUD GAUGES ── */}
                {showAngleHUD && (
                    <>
                        {/* Left Side: Torso & Camera Distance HUD */}
                        <div className="absolute top-16 left-3 pointer-events-none space-y-2 max-w-[150px]">
                            {/* Torso Inclination Card */}
                            <div className="bg-[#0B1326]/85 backdrop-blur-md p-2.5 rounded-lg border border-outline-variant/25 shadow-lg">
                                <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant/80 uppercase">
                                    <span>Torso Tilt</span>
                                    <span className="material-symbols-outlined text-[13px] text-[#00E5FF]">accessibility</span>
                                </div>
                                <div className="text-base font-mono font-bold text-white mt-0.5">
                                    {jointAngles.torso_angle_deg ?? 0}°
                                </div>
                                <div className="w-full bg-white/10 h-1 rounded-full overflow-hidden mt-1.5">
                                    <div 
                                        className="h-full bg-[#00E5FF] rounded-full transition-all duration-150"
                                        style={{ width: `${Math.min(100, ((jointAngles.torso_angle_deg ?? 0) / 90) * 100)}%` }}
                                    />
                                </div>
                            </div>

                            {/* Camera Distance Z Card */}
                            <div className="bg-[#0B1326]/85 backdrop-blur-md p-2.5 rounded-lg border border-outline-variant/25 shadow-lg">
                                <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant/80 uppercase">
                                    <span>Depth (Z)</span>
                                    <span className="material-symbols-outlined text-[13px] text-sky-400">straighten</span>
                                </div>
                                <div className="text-base font-mono font-bold text-sky-400 mt-0.5">
                                    {jointAngles.camera_distance_m ?? 2.5} <span className="text-xs font-normal">m</span>
                                </div>
                            </div>
                        </div>

                        {/* Right Side: Knee & Elbow Flexion HUD */}
                        <div className="absolute top-16 right-3 pointer-events-none space-y-2 max-w-[170px]">
                            {/* Knee Flexion Angles */}
                            <div className="bg-[#0B1326]/85 backdrop-blur-md p-2.5 rounded-lg border border-outline-variant/25 shadow-lg">
                                <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant/80 uppercase">
                                    <span>Knee Flexion</span>
                                    <span className="material-symbols-outlined text-[13px] text-emerald-400">directions_run</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 mt-1">
                                    <div>
                                        <div className="text-[9px] text-on-surface-variant/70 uppercase">Left</div>
                                        <div className="text-sm font-mono font-bold text-white">
                                            {jointAngles.left_knee_flexion_deg ?? 0}°
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[9px] text-on-surface-variant/70 uppercase">Right</div>
                                        <div className="text-sm font-mono font-bold text-white">
                                            {jointAngles.right_knee_flexion_deg ?? 0}°
                                        </div>
                                    </div>
                                </div>
                                {jointAngles.left_knee_flexion_deg !== undefined && (
                                    <div className="mt-1.5">
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${getKneeStatus(jointAngles.left_knee_flexion_deg).color}`}>
                                            {getKneeStatus(jointAngles.left_knee_flexion_deg).label}
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* Elbow Angles */}
                            <div className="bg-[#0B1326]/85 backdrop-blur-md p-2.5 rounded-lg border border-outline-variant/25 shadow-lg">
                                <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant/80 uppercase">
                                    <span>Elbow Angles</span>
                                    <span className="material-symbols-outlined text-[13px] text-amber-400">pan_tool</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 mt-1 text-xs">
                                    <div>
                                        <div className="text-[9px] text-on-surface-variant/70 uppercase">L Arm</div>
                                        <div className="text-xs font-mono font-bold text-amber-300">
                                            {jointAngles.left_elbow_angle_deg ?? 0}°
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[9px] text-on-surface-variant/70 uppercase">R Arm</div>
                                        <div className="text-xs font-mono font-bold text-amber-300">
                                            {jointAngles.right_elbow_angle_deg ?? 0}°
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}

                {/* Floating Orbit Help */}
                <div className="absolute bottom-3 left-3 pointer-events-none">
                    <span className="text-[10px] text-on-surface-variant/70 bg-black/50 px-2 py-1 rounded backdrop-blur-xs font-mono border border-white/5">
                        Drag to rotate 360° • Scroll to zoom • Press F for Fullscreen
                    </span>
                </div>

                {/* Bottom Right Camera & Orbit Controls */}
                <div className="absolute bottom-3 right-3 flex items-center gap-1.5 pointer-events-auto">
                    <div className="flex items-center gap-0.5 bg-[#0B1326]/85 backdrop-blur-md p-0.5 rounded-lg border border-outline-variant/20 text-[10px] font-bold">
                        <button
                            onClick={() => setCameraPreset("iso")}
                            className="px-2 py-1 rounded hover:bg-[#00E5FF]/20 hover:text-[#00E5FF] text-on-surface-variant transition-colors"
                            title="3D Isometric Perspective"
                        >
                            3D Iso
                        </button>
                        <button
                            onClick={() => setCameraPreset("front")}
                            className="px-2 py-1 rounded hover:bg-[#00E5FF]/20 hover:text-[#00E5FF] text-on-surface-variant transition-colors"
                            title="Front View"
                        >
                            Front
                        </button>
                        <button
                            onClick={() => setCameraPreset("side")}
                            className="px-2 py-1 rounded hover:bg-[#00E5FF]/20 hover:text-[#00E5FF] text-on-surface-variant transition-colors"
                            title="Side Profile (90°)"
                        >
                            Side
                        </button>
                        <button
                            onClick={() => setCameraPreset("top")}
                            className="px-2 py-1 rounded hover:bg-[#00E5FF]/20 hover:text-[#00E5FF] text-on-surface-variant transition-colors"
                            title="Top Down"
                        >
                            Top
                        </button>
                    </div>

                    <button
                        onClick={() => setAutoRotate(!autoRotate)}
                        className={`p-1.5 rounded-lg text-xs border backdrop-blur-md transition-all ${
                            autoRotate ? "bg-[#00E5FF]/20 text-[#00E5FF] border-[#00E5FF]/40" : "bg-[#0B1326]/85 text-on-surface-variant hover:text-white border-outline-variant/20"
                        }`}
                        title="360° Auto-Rotate"
                    >
                        <span className="material-symbols-outlined text-[14px]">360</span>
                    </button>
                    <button
                        onClick={handleResetCamera}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#0B1326]/85 text-on-surface-variant hover:text-white border border-outline-variant/20 backdrop-blur-md transition-colors"
                    >
                        Reset
                    </button>
                </div>
            </div>

            {/* ── INTEGRATED BOTTOM TIMELINE PLAYER CONTROLS ── */}
            <div className="p-3 bg-[#0B1326] border-t border-outline-variant/20 flex flex-col gap-2 shrink-0">
                {/* Timeline Scrubber */}
                <div className="flex items-center gap-3">
                    <button
                        onClick={onTogglePlay}
                        className="w-8 h-8 rounded-full bg-[#00E5FF] hover:bg-[#00E5FF]/90 text-[#070B14] flex items-center justify-center shadow-lg transition-transform active:scale-95"
                        title={isPlaying ? "Pause (Space)" : "Play Activity (Space)"}
                    >
                        <span className="material-symbols-outlined text-[18px]">
                            {isPlaying ? "pause" : "play_arrow"}
                        </span>
                    </button>

                    <div className="flex-1 relative flex items-center">
                        <input
                            type="range"
                            min={0}
                            max={duration || 14}
                            step={0.05}
                            value={currentTime}
                            onChange={(e) => onSeek?.(parseFloat(e.target.value))}
                            className="w-full h-1.5 bg-surface-variant rounded-full appearance-none cursor-pointer accent-[#00E5FF] focus:outline-none"
                        />
                    </div>

                    <div className="text-xs font-mono font-bold text-on-surface-variant whitespace-nowrap">
                        <span className="text-[#00E5FF]">{formatSec(currentTime)}</span> / {formatSec(duration || 14)}
                    </div>

                    {/* Fullscreen Mode Toggle Button */}
                    <button
                        onClick={toggleFullscreen}
                        className={`p-1.5 rounded-lg border backdrop-blur-md transition-all flex items-center justify-center text-xs ml-1 ${
                            isFullscreen 
                                ? "bg-[#00E5FF] text-[#070B14] border-[#00E5FF] shadow-[0_0_10px_#00E5FF]" 
                                : "bg-[#0B1326]/85 text-on-surface-variant hover:text-[#00E5FF] hover:bg-[#00E5FF]/10 border-outline-variant/25"
                        }`}
                        title={isFullscreen ? "Exit Fullscreen (Esc or F)" : "Fullscreen Mode (F)"}
                    >
                        <span className="material-symbols-outlined text-[18px]">
                            {isFullscreen ? "fullscreen_exit" : "fullscreen"}
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
}
