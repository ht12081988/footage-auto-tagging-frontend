"use client";

import React, { useMemo } from "react";

export type OverlayMode = "2d" | "3d-mesh" | "3d-skeleton" | "none";

interface VideoPoseOverlayProps {
    currentTime: number;
    overlayMode: OverlayMode;
    detections: any[];
    sam3dPoses: any[];
    selectedDetectionId?: number | null;
    selectedTrackId?: number | null;
    videoSize?: { width: number; height: number };
}

// Canonical 70-joint bone connections (matching backend SAM3D_BONES)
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
    // Left Hand Fingers
    [20, 22], [22, 23], [23, 24], [24, 25], [25, 26],
    [22, 27], [27, 28], [28, 29], [29, 30],
    [22, 31], [31, 32], [32, 33], [33, 34],
    [22, 35], [35, 36], [36, 37], [37, 38],
    [22, 39], [39, 40], [40, 41], [41, 42],
    // Right Hand Fingers
    [21, 43], [43, 44], [44, 45], [45, 46], [46, 47],
    [43, 48], [48, 49], [49, 50], [50, 51],
    [43, 52], [52, 53], [53, 54], [54, 55],
    [43, 56], [56, 57], [57, 58], [58, 59],
    [43, 60], [60, 61], [61, 62], [62, 63]
];

export default function VideoPoseOverlay({
    currentTime,
    overlayMode,
    detections,
    sam3dPoses,
    selectedDetectionId,
    selectedTrackId,
    videoSize = { width: 16, height: 9 }
}: VideoPoseOverlayProps) {
    if (overlayMode === "none") return null;

    // Filter active 2D detections matching current video time (within 0.35s window)
    const activeDetections = useMemo(() => {
        return detections.filter(d => Math.abs(d.timestamp_sec - currentTime) < 0.35);
    }, [detections, currentTime]);

    // Interpolate active SAM 3D poses smoothly matching current video time
    const active3DPoses = useMemo(() => {
        if (!sam3dPoses || sam3dPoses.length === 0) return [];

        // Group poses by track_id
        const trackMap = new Map<number, any[]>();
        for (const p of sam3dPoses) {
            const tid = p.track_id ?? 0;
            if (!trackMap.has(tid)) trackMap.set(tid, []);
            trackMap.get(tid)!.push(p);
        }

        const interpolated: any[] = [];

        trackMap.forEach((trackPoses) => {
            trackPoses.sort((a, b) => a.timestamp_sec - b.timestamp_sec);

            // Find closest adjacent frames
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

            // Both keyframes exist within valid window
            if (p0 && p1 && p0 !== p1) {
                const dt = p1.timestamp_sec - p0.timestamp_sec;
                if (dt <= 2.5 && currentTime >= p0.timestamp_sec - 0.5 && currentTime <= p1.timestamp_sec + 0.5) {
                    const t = Math.max(0, Math.min(1, (currentTime - p0.timestamp_sec) / Math.max(dt, 0.001)));
                    
                    // Linear interpolation for 2D projected keypoints
                    const kps0 = p0.keypoints_2d_proj || [];
                    const kps1 = p1.keypoints_2d_proj || [];
                    const interpKps2d = kps0.map((pt0: [number, number], idx: number) => {
                        const pt1 = kps1[idx];
                        if (!pt0 || !pt1) return pt0 || pt1;
                        return [
                            pt0[0] + (pt1[0] - pt0[0]) * t,
                            pt0[1] + (pt1[1] - pt0[1]) * t,
                        ];
                    });

                    // Interpolated camera translation
                    const c0 = p0.camera_translation || [0, 0, 2.5];
                    const c1 = p1.camera_translation || c0;
                    const interpCam = [
                        c0[0] + (c1[0] - c0[0]) * t,
                        c0[1] + (c1[1] - c0[1]) * t,
                        c0[2] + (c1[2] - c0[2]) * t,
                    ];

                    interpolated.push({
                        ...p0,
                        keypoints_2d_proj: interpKps2d,
                        camera_translation: interpCam,
                        joint_angles: t > 0.5 ? (p1.joint_angles || p0.joint_angles) : p0.joint_angles,
                        confidence: (1 - t) * (p0.confidence || 0.9) + t * (p1.confidence || 0.9)
                    });
                    return;
                }
            }

            // Single closest keyframe fallback
            const target = p0 || p1;
            if (target && Math.abs(target.timestamp_sec - currentTime) <= 1.2) {
                interpolated.push(target);
            }
        });

        return interpolated;
    }, [sam3dPoses, currentTime]);

    return (
        <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
            <svg 
                className="w-full h-full"
                viewBox="0 0 100 100" 
                preserveAspectRatio="none"
            >
                <defs>
                    <filter id="cyanGlow" x="-30%" y="-30%" width="160%" height="160%">
                        <feGaussianBlur stdDeviation="0.5" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                    </filter>
                    <filter id="meshGlow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="0.35" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                    </filter>
                    <linearGradient id="meshGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#0077FF" stopOpacity="0.2" />
                    </linearGradient>
                </defs>

                {/* ── 1. 2D CONTOUR MODE ── */}
                {overlayMode === "2d" && activeDetections.map((det, idx) => {
                    let segPoints: [number, number][] = [];
                    if (det.segmentation_json) {
                        try {
                            const parsed = typeof det.segmentation_json === "string" 
                                ? JSON.parse(det.segmentation_json) 
                                : det.segmentation_json;
                            if (Array.isArray(parsed)) segPoints = parsed;
                        } catch (e) {}
                    }

                    let bbox: number[] = [];
                    if (det.bbox_json) {
                        try {
                            const parsed = typeof det.bbox_json === "string"
                                ? JSON.parse(det.bbox_json)
                                : det.bbox_json;
                            if (Array.isArray(parsed)) bbox = parsed;
                        } catch (e) {}
                    }

                    const isSelected = selectedDetectionId === det.id;
                    const strokeColor = isSelected ? "#00E5FF" : "#3B82F6";
                    const fillColor = isSelected ? "rgba(0, 229, 255, 0.22)" : "rgba(59, 130, 246, 0.14)";

                    return (
                        <g key={`det-2d-${idx}`}>
                            {segPoints.length > 2 ? (
                                <polygon
                                    points={segPoints.map(p => `${p[0] * 100},${p[1] * 100}`).join(" ")}
                                    fill={fillColor}
                                    stroke={strokeColor}
                                    strokeWidth="0.45"
                                    vectorEffect="non-scaling-stroke"
                                    style={{ filter: isSelected ? "url(#cyanGlow)" : "none" }}
                                />
                            ) : bbox.length === 4 ? (
                                <rect
                                    x={bbox[0] * 100}
                                    y={bbox[1] * 100}
                                    width={(bbox[2] - bbox[0]) * 100}
                                    height={(bbox[3] - bbox[1]) * 100}
                                    fill={fillColor}
                                    stroke={strokeColor}
                                    strokeWidth="0.45"
                                    vectorEffect="non-scaling-stroke"
                                    rx="0.8"
                                />
                            ) : null}

                            {/* Label Tag */}
                            {bbox.length === 4 && (
                                <g transform={`translate(${bbox[0] * 100}, ${Math.max(2.5, bbox[1] * 100 - 1.2)})`}>
                                    <rect
                                        x="0"
                                        y="-3.2"
                                        width="18"
                                        height="3.6"
                                        rx="0.6"
                                        fill="#0B0F17"
                                        fillOpacity="0.88"
                                        stroke={strokeColor}
                                        strokeWidth="0.2"
                                    />
                                    <text
                                        x="1.2"
                                        y="-0.8"
                                        fill="#FFFFFF"
                                        fontSize="2.1"
                                        fontWeight="bold"
                                        fontFamily="sans-serif"
                                    >
                                        {det.object_type?.toUpperCase() || "OBJECT"} {Math.round(det.confidence * 100)}%
                                    </text>
                                </g>
                            )}
                        </g>
                    );
                })}

                {/* ── 2. 3D MESH MODE (Projected 3D Body Surface Mesh) ── */}
                {overlayMode === "3d-mesh" && active3DPoses.map((pose, pIdx) => {
                    const kps2d: [number, number][] = pose.keypoints_2d_proj || [];
                    const faces: number[][] = pose.mesh_faces || [];
                    const isSelected = selectedTrackId === pose.track_id;

                    if (!kps2d || kps2d.length < 17) return null;

                    // Compute top point for badge placement
                    let minPtY = 1.0;
                    let minPtX = 0.5;
                    for (const pt of kps2d) {
                        if (pt && pt[1] < minPtY) {
                            minPtY = pt[1];
                            minPtX = pt[0];
                        }
                    }

                    return (
                        <g key={`sam3d-mesh-${pIdx}`}>
                            {/* 1. Triangular Facet Meshes */}
                            {faces.map((face, fIdx) => {
                                const v0 = kps2d[face[0]];
                                const v1 = kps2d[face[1]];
                                const v2 = kps2d[face[2]];
                                if (!v0 || !v1 || !v2) return null;

                                return (
                                    <polygon
                                        key={`mesh-face-${fIdx}`}
                                        points={`${v0[0] * 100},${v0[1] * 100} ${v1[0] * 100},${v1[1] * 100} ${v2[0] * 100},${v2[1] * 100}`}
                                        fill="url(#meshGrad)"
                                        stroke="#00E5FF"
                                        strokeWidth="0.22"
                                        strokeOpacity="0.85"
                                        vectorEffect="non-scaling-stroke"
                                        style={{ filter: "url(#meshGlow)" }}
                                    />
                                );
                            })}

                            {/* 2. Volumetric Limb & Spine Outline Contours */}
                            {SAM3D_BONES.slice(0, 22).map(([j1, j2], bIdx) => {
                                const p1 = kps2d[j1];
                                const p2 = kps2d[j2];
                                if (!p1 || !p2) return null;
                                return (
                                    <line
                                        key={`mesh-edge-${bIdx}`}
                                        x1={p1[0] * 100}
                                        y1={p1[1] * 100}
                                        x2={p2[0] * 100}
                                        y2={p2[1] * 100}
                                        stroke="#FFFFFF"
                                        strokeWidth="0.35"
                                        strokeOpacity="0.85"
                                        vectorEffect="non-scaling-stroke"
                                    />
                                );
                            })}

                            {/* 3. Surface Joint Anchor Nodes */}
                            {kps2d.slice(0, 22).map((pt, kIdx) => {
                                if (!pt) return null;
                                return (
                                    <circle
                                        key={`mesh-node-${kIdx}`}
                                        cx={pt[0] * 100}
                                        cy={pt[1] * 100}
                                        r="0.5"
                                        fill="#00E5FF"
                                        stroke="#0B0F17"
                                        strokeWidth="0.1"
                                        vectorEffect="non-scaling-stroke"
                                    />
                                );
                            })}

                            {/* 4. 3D Depth & Track Badge */}
                            <g transform={`translate(${Math.max(2, Math.min(80, minPtX * 100 - 10))}, ${Math.max(3.5, minPtY * 100 - 4.5)})`}>
                                <rect
                                    x="0"
                                    y="0"
                                    width="22"
                                    height="4.2"
                                    rx="0.8"
                                    fill="#0B0F17"
                                    fillOpacity="0.9"
                                    stroke="#00E5FF"
                                    strokeWidth="0.25"
                                />
                                <text
                                    x="1.8"
                                    y="2.8"
                                    fill="#00E5FF"
                                    fontSize="2.3"
                                    fontWeight="bold"
                                    fontFamily="sans-serif"
                                >
                                    🧊 3D MESH #{pose.track_id} ({pose.camera_translation?.[2] || 2.2}m)
                                </text>
                            </g>
                        </g>
                    );
                })}

                {/* ── 3. 3D SKELETON 70-JOINT MODE ── */}
                {overlayMode === "3d-skeleton" && active3DPoses.map((pose, pIdx) => {
                    const kps2d: [number, number][] = pose.keypoints_2d_proj || [];
                    const isSelected = selectedTrackId === pose.track_id;

                    if (!kps2d || kps2d.length < 17) return null;

                    let minPtY = 1.0;
                    let minPtX = 0.5;
                    for (const pt of kps2d) {
                        if (pt && pt[1] < minPtY) {
                            minPtY = pt[1];
                            minPtX = pt[0];
                        }
                    }

                    return (
                        <g key={`sam3d-skel-${pIdx}`}>
                            {/* Render Bones */}
                            {SAM3D_BONES.map(([j1, j2], bIdx) => {
                                const p1 = kps2d[j1];
                                const p2 = kps2d[j2];
                                if (!p1 || !p2) return null;

                                const isHandBone = (j1 >= 22 && j1 <= 63) || (j2 >= 22 && j2 <= 63);
                                const strokeColor = isHandBone ? "#FFA726" : (isSelected ? "#00E5FF" : "#00FFC2");
                                const strokeWidth = isHandBone ? "0.2" : "0.55";

                                return (
                                    <line
                                        key={`skel-bone-${bIdx}`}
                                        x1={p1[0] * 100}
                                        y1={p1[1] * 100}
                                        x2={p2[0] * 100}
                                        y2={p2[1] * 100}
                                        stroke={strokeColor}
                                        strokeWidth={strokeWidth}
                                        strokeLinecap="round"
                                        vectorEffect="non-scaling-stroke"
                                        style={{ filter: "url(#cyanGlow)" }}
                                    />
                                );
                            })}

                            {/* Render 70 Joint Nodes */}
                            {kps2d.map((pt, kIdx) => {
                                if (!pt) return null;
                                const isHandJoint = kIdx >= 22 && kIdx <= 63;
                                const r = isHandJoint ? 0.35 : 0.65;
                                const nodeColor = isHandJoint ? "#FFA726" : "#00E5FF";

                                return (
                                    <circle
                                        key={`skel-node-${kIdx}`}
                                        cx={pt[0] * 100}
                                        cy={pt[1] * 100}
                                        r={r}
                                        fill={nodeColor}
                                        stroke="#0B0F17"
                                        strokeWidth="0.1"
                                        vectorEffect="non-scaling-stroke"
                                    />
                                );
                            })}

                            {/* Biomechanical Telemetry Annotation */}
                            <g transform={`translate(${Math.max(2, Math.min(74, minPtX * 100 - 12))}, ${Math.max(3.5, minPtY * 100 - 4.5)})`}>
                                <rect
                                    x="0"
                                    y="0"
                                    width="28"
                                    height="4.2"
                                    rx="0.8"
                                    fill="#0B0F17"
                                    fillOpacity="0.9"
                                    stroke="#00FFC2"
                                    strokeWidth="0.25"
                                />
                                <text
                                    x="1.5"
                                    y="2.8"
                                    fill="#00FFC2"
                                    fontSize="2.1"
                                    fontWeight="bold"
                                    fontFamily="sans-serif"
                                >
                                    🦴 {pose.joint_angles?.posture || "Pose"} | Torso: {pose.joint_angles?.torso_angle_deg || 0}°
                                </text>
                            </g>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}
