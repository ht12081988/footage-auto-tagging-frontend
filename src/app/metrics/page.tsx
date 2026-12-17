"use client";

import Layout from "@/components/Layout";

interface MetricItem {
    name: string;
    key: string;
    description: string;
    min: string;
    max: string;
    formula: string;
    visualTip: string;
}

const METRICS_MASTER: MetricItem[] = [
    {
        name: "Body Orientation Angle",
        key: "BODY_ORIENTATION_ANGLE",
        description: "Angle of the vector from nose to hip center relative to vertical. Detects overall body posture.",
        min: "0° (Upright)",
        max: "90° (Flat)",
        formula: "atan(|nose.x - hip_center.x| / |nose.y - hip_center.y|)",
        visualTip: "Lying down / prostrate states return values > 70°."
    },
    {
        name: "Torso Angle (Vertical)",
        key: "TORSO_ANGLE_VERT",
        description: "Vertical tilt of the spine/torso (from shoulder center to hip center). Detects bending or crouching.",
        min: "0° (Upright)",
        max: "90° (Parallel to floor)",
        formula: "atan(|shoulder.x - hip.x| / |shoulder.y - hip.y|)",
        visualTip: "Bending forward or sitting slouched yields values > 40°."
    },
    {
        name: "Knee Angle",
        key: "KNEE_ANGLE",
        description: "Interior angle of the knee joint. Measures leg flexion and squatting depth.",
        min: "0° (Fully compressed)",
        max: "180° (Straight standing)",
        formula: "joint_angle(hip, knee, ankle)",
        visualTip: "Parallel squat / sitting returns < 115°."
    },
    {
        name: "Elbow Angle",
        key: "ELBOW_ANGLE",
        description: "Interior angle of the elbow joint. Measures arm extension.",
        min: "0° (Fully bent)",
        max: "180° (Fully extended)",
        formula: "joint_angle(shoulder, elbow, wrist)",
        visualTip: "Straight arms return 180°; standard bicep curls/bends drop below 60°."
    },
    {
        name: "Stance Width Ratio",
        key: "STANCE_WIDTH_RATIO",
        description: "Distance between left and right ankles, relative to shoulder width. Detects spread posture.",
        min: "0.5 (Narrow)",
        max: "2.5 (Extremely wide)",
        formula: "dist(left_ankle, right_ankle) / dist(left_shoulder, right_shoulder)",
        visualTip: "A wide stance (e.g., ready stance or fighting stance) returns > 1.4."
    },
    {
        name: "Head Forward Lean",
        key: "HEAD_FORWARD_LEAN",
        description: "Horizontal drift of the head/nose relative to the shoulder center line. Tracks fatigue or slouching.",
        min: "0.0 (Perfect posture)",
        max: "0.5 (Severe slump)",
        formula: "|nose.x - shoulder.x| / body_height",
        visualTip: "Looking down at a device or intense slouching returns values > 0.2."
    },
    {
        name: "Gaze Alignment",
        key: "GAZE_ALIGNMENT",
        description: "Pitch of the face plane relative to the horizon. Measures if eyes are looking up, down, or forward.",
        min: "-90° (Looking straight down)",
        max: "90° (Looking straight up)",
        formula: "((ear.y - nose.y) / body_height) * 60",
        visualTip: "Negative degrees indicate looking down; positive values represent looking up."
    }
];

export default function MetricsMasterPage() {
    return (
        <Layout activePage="metrics">
            <div className="px-6 md:px-margin-desktop max-w-7xl mx-auto space-y-6">
                
                {/* Header */}
                <header className="glass-panel p-6 rounded-2xl border border-outline-variant/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-surface-container/30">
                    <div>
                        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                            <span className="material-symbols-outlined text-primary text-[28px]">fitness_center</span>
                            Metrics Master
                        </h1>
                        <p className="text-xs text-on-surface-variant mt-1.5 max-w-2xl">
                            Reference catalog of human geometric features calculated in real-time from RTMPose wholebody keypoint data. Combine these metrics in the Rules Engine to define custom security alerts.
                        </p>
                    </div>
                </header>

                {/* Metrics Table Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {METRICS_MASTER.map((m) => (
                        <div key={m.key} className="glass-panel p-5 rounded-2xl border border-outline-variant/30 flex flex-col justify-between hover:border-primary/50 hover:shadow-[0_4px_20px_rgba(3,169,244,0.1)] transition-all duration-300 group bg-surface-container/20 backdrop-blur-md">
                            <div className="space-y-3">
                                <div className="flex justify-between items-start">
                                    <h3 className="text-base font-bold text-white group-hover:text-primary transition-colors">{m.name}</h3>
                                    <span className="font-mono text-[9px] bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-md font-bold tracking-wider uppercase">
                                        {m.key}
                                    </span>
                                </div>
                                <p className="text-xs text-on-surface-variant leading-relaxed">{m.description}</p>
                                
                                <div className="p-3 bg-black/40 rounded-xl space-y-1.5 border border-outline-variant/5">
                                    <div className="flex justify-between text-[11px]">
                                        <span className="text-on-surface-variant font-medium">Mathematical Formula:</span>
                                        <span className="font-mono text-white/80">{m.formula}</span>
                                    </div>
                                    <div className="flex justify-between text-[11px]">
                                        <span className="text-on-surface-variant font-medium">Expected Range:</span>
                                        <span className="font-semibold text-white">{m.min} to {m.max}</span>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="mt-4 pt-3 border-t border-outline-variant/10 flex items-center gap-2 text-[10px] text-tertiary-fixed-dim bg-tertiary/5 px-3 py-2 rounded-lg border border-tertiary/10">
                                <span className="material-symbols-outlined text-[14px]">info</span>
                                <span className="font-medium"><strong>Operational Threshold:</strong> {m.visualTip}</span>
                            </div>
                        </div>
                    ))}
                </div>

            </div>
        </Layout>
    );
}
