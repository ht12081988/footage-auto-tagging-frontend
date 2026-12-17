"use client";

import { API_BASE_URL } from "@/config";
import { useEffect, useState } from "react";
import Layout from "../../components/Layout";

const COCO_CLASSES = [
    'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat', 'traffic light',
    'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog', 'horse', 'sheep', 'cow',
    'elephant', 'bear', 'zebra', 'giraffe', 'backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee',
    'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard',
    'tennis racket', 'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple',
    'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch',
    'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone',
    'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear',
    'hair drier', 'toothbrush'
];

const ACTIVITY_CLASSES = [
    "walking / moving",
    "running / sprinting",
    "falling / stumbling",
    "aggressive posturing / fighting",
    "sitting / lying down",
    "climbing",
    "eating / drinking",
    "clapping / cheering",
    "jumping / erratic movement",
    "behaving suspiciously",
    "playing sports & athletics",
    "playing musical instruments",
    "engaging in hobbies & crafts",
    "doing household chores",
    "performing manual labor",
    "grooming / personal care",
    "socializing / interacting"
];

const ACTIVITY_DISPLAY_NAMES: Record<string, string> = {
    "walking / moving": "Walking / Moving",
    "running / sprinting": "Running / Sprinting",
    "falling / stumbling": "Falling / Stumbling",
    "aggressive posturing / fighting": "Aggressive Posturing / Fighting",
    "sitting / lying down": "Sitting / Lying Down",
    "climbing": "Climbing",
    "eating / drinking": "Eating / Drinking",
    "clapping / cheering": "Clapping / Cheering",
    "jumping / erratic movement": "Jumping / Erratic Movement",
    "behaving suspiciously": "Behaving Suspiciously",
    "playing sports & athletics": "Playing Sports & Athletics",
    "playing musical instruments": "Playing Musical Instruments",
    "engaging in hobbies & crafts": "Engaging in Hobbies & Crafts",
    "doing household chores": "Doing Household Chores",
    "performing manual labor": "Performing Manual Labor",
    "grooming / personal care": "Grooming / Personal Care",
    "socializing / interacting": "Socializing / Interacting"
};

const ACTIVITY_DESCRIPTIONS: Record<string, string> = {
    "walking / moving": "normal pedestrian walking, strolling, pacing, marching, skating, skateboarding, hoverboarding, etc.",
    "running / sprinting": "running, jogging, sprinting, and running on a treadmill.",
    "falling / stumbling": "slip and fall, tripping, stumbling, sliding down.",
    "aggressive posturing / fighting": "physical altercations, punching, kicking, wrestling, slapping, and pushing.",
    "sitting / lying down": "sitting on chairs/floor, lying down, kneeling, or collapsing.",
    "climbing": "climbing stairs, ladders, fences, or rocks.",
    "eating / drinking": "consuming food or beverages.",
    "clapping / cheering": "clapping hands, cheering, or high-fives in a crowd.",
    "jumping / erratic movement": "jumping, skipping rope, vaulting, and jumping jacks.",
    "behaving suspiciously": "crawling, searching pockets, texting/using phone, and carrying heavy items.",
    "playing sports & athletics": "sports like basketball, tennis, soccer, swimming, golf, and gymnastics.",
    "playing musical instruments": "playing violin, guitar, drums, piano, flute, and other instruments.",
    "engaging in hobbies & crafts": "hobbies like knitting, sewing, drawing, painting, reading, and origami.",
    "doing household chores": "cleaning, sweeping, washing dishes, vacuuming, and cooking.",
    "performing manual labor": "digging, gardening, hammering, sawing, welding, and crane operation.",
    "grooming / personal care": "washing hands/face, brushing teeth/hair, shaving, and applying makeup.",
    "socializing / interacting": "hugging, kissing, shaking hands, talking, laughing, and whispering."
};

interface TargetClass {
    id: string;
    name: string;
    is_enabled: boolean;
}

export default function Settings() {
    const [targets, setTargets] = useState<TargetClass[]>([]);
    const [loading, setLoading] = useState(true);
    const [operatorModel, setOperatorModel] = useState("yolov8n.pt");
    const [newTarget, setNewTarget] = useState("");
    const [isAdding, setIsAdding] = useState(false);
    const [activeTab, setActiveTab] = useState<"default" | "custom" | "activities">("default");

    useEffect(() => {
        fetchTargets();
        const opStr = localStorage.getItem("sentinel_operator");
        if (opStr) {
            try {
                const op = JSON.parse(opStr);
                if (op.ai_model) setOperatorModel(op.ai_model);
            } catch (e) { }
        }
    }, []);

    const fetchTargets = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/targets`);
            const data = await res.json();
            setTargets(data);
        } catch (error) {
            console.error("Error fetching targets:", error);
        } finally {
            setLoading(false);
        }
    };

    const toggleTarget = async (name: string, currentState: boolean) => {
        try {
            // Optimistic UI update
            setTargets(targets.map(t => t.name === name ? { ...t, is_enabled: !currentState } : t));

            await fetch(`${API_BASE_URL}/targets/${name}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ is_enabled: !currentState })
            });
        } catch (error) {
            console.error("Error toggling target:", error);
            // Revert on error
            fetchTargets();
        }
    };

    const deleteTarget = async (e: React.MouseEvent, name: string) => {
        e.stopPropagation();
        if (!confirm(`Are you sure you want to delete '${name}'?`)) return;
        
        try {
            // Optimistic UI update
            setTargets(targets.filter(t => t.name !== name));

            await fetch(`${API_BASE_URL}/targets/${name}`, {
                method: "DELETE"
            });
        } catch (error) {
            console.error("Error deleting target:", error);
            fetchTargets(); // Revert on error
        }
    };

    const addTarget = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTarget.trim()) return;
        setIsAdding(true);
        try {
            const res = await fetch(`${API_BASE_URL}/targets`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: newTarget.trim() })
            });
            if (res.ok) {
                setNewTarget("");
                fetchTargets();
            } else {
                console.error("Failed to add target");
            }
        } catch (error) {
            console.error("Error adding target:", error);
        } finally {
            setIsAdding(false);
        }
    };

    const currentTabTargets = targets.filter(t => {
        const nameLower = t.name.toLowerCase();
        if (activeTab === "default") {
            return COCO_CLASSES.includes(nameLower);
        } else if (activeTab === "activities") {
            return ACTIVITY_CLASSES.includes(nameLower);
        } else {
            return !COCO_CLASSES.includes(nameLower) && !ACTIVITY_CLASSES.includes(nameLower);
        }
    });
    const allEnabled = currentTabTargets.length > 0 && currentTabTargets.every(t => t.is_enabled);

    const toggleAll = async () => {
        if (currentTabTargets.length === 0) return;
        const newState = !allEnabled;
        const targetNames = currentTabTargets.map(t => t.name);

        // Optimistic UI update
        setTargets(targets.map(t => targetNames.includes(t.name) ? { ...t, is_enabled: newState } : t));

        try {
            await fetch(`${API_BASE_URL}/targets/bulk`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ names: targetNames, is_enabled: newState })
            });
        } catch (error) {
            console.error("Error in bulk toggle:", error);
            fetchTargets();
        }
    };

    return (
        <Layout activePage="search">
            <div className="max-w-7xl mx-auto px-4 md:px-8 mt-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-display-md text-white font-bold mb-2">Detection Targets</h1>
                        <p className="text-on-surface-variant max-w-2xl text-[14px]">
                            Configure which object classes the Sentinel AI model actively monitors for in uploaded surveillance feeds. Classes disabled here will be ignored during video processing.
                        </p>
                    </div>
                    <div className="bg-surface-container-low border border-primary/20 px-4 py-3 rounded-lg flex flex-col items-start gap-1 min-w-[200px]">
                        <span className="text-[11px] font-bold tracking-wider text-on-surface-variant uppercase">Assigned Engine</span>
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-primary text-[18px]">memory</span>
                            <span className="font-mono text-[14px] text-white font-bold">{operatorModel}</span>
                        </div>
                    </div>
                </div>

                <form onSubmit={addTarget} className="mb-8 flex items-center gap-3">
                    <input
                        type="text"
                        value={newTarget}
                        onChange={(e) => setNewTarget(e.target.value)}
                        placeholder="Add custom target (e.g. fire, knife)..."
                        className="bg-surface-container border border-outline-variant/30 text-white text-[14px] px-4 py-3 rounded-lg focus:outline-none focus:border-primary/50 transition-colors flex-1 max-w-sm"
                        disabled={isAdding}
                    />
                    <button 
                        type="submit" 
                        disabled={isAdding || !newTarget.trim()}
                        className="bg-primary hover:bg-primary/90 text-on-primary px-6 py-3 rounded-lg font-bold text-[14px] transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                        {isAdding ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        ) : (
                            <span className="material-symbols-outlined text-[18px]">add</span>
                        )}
                        Add Target
                    </button>
                </form>

                {loading ? (
                    <div className="flex justify-center items-center py-20">
                        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
                    </div>
                ) : (
                    <>
                        <div className="flex justify-between items-end border-b border-outline-variant/30 mb-6">
                            <div className="flex">
                                <button
                                    onClick={() => setActiveTab("default")}
                                    className={`px-6 py-3 font-bold text-[14px] transition-colors relative ${activeTab === "default" ? "text-primary" : "text-on-surface-variant hover:text-white"}`}
                                >
                                    Default Objects
                                    {activeTab === "default" && (
                                        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t-full"></div>
                                    )}
                                </button>
                                <button
                                    onClick={() => setActiveTab("custom")}
                                    className={`px-6 py-3 font-bold text-[14px] transition-colors relative ${activeTab === "custom" ? "text-primary" : "text-on-surface-variant hover:text-white"}`}
                                >
                                    Custom Actions & Objects
                                    {activeTab === "custom" && (
                                        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t-full"></div>
                                    )}
                                </button>
                                <button
                                    onClick={() => setActiveTab("activities")}
                                    className={`px-6 py-3 font-bold text-[14px] transition-colors relative ${activeTab === "activities" ? "text-primary" : "text-on-surface-variant hover:text-white"}`}
                                >
                                    AI Activities
                                    {activeTab === "activities" && (
                                        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t-full"></div>
                                    )}
                                </button>
                            </div>
                            {currentTabTargets.length > 0 && (
                                <div className="mb-2 mr-2">
                                    <button 
                                        onClick={toggleAll} 
                                        className="text-[12px] uppercase tracking-wider font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">
                                            {allEnabled ? 'visibility_off' : 'visibility'}
                                        </span>
                                        {allEnabled ? 'Disable All' : 'Enable All'}
                                    </button>
                                </div>
                            )}
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                            {currentTabTargets.map((target) => {
                                const nameLower = target.name.toLowerCase();
                                const isActivity = ACTIVITY_CLASSES.includes(nameLower);
                                return (
                                    <div
                                        key={target.id}
                                        onClick={() => toggleTarget(target.name, target.is_enabled)}
                                        className={`p-4 rounded-lg border cursor-pointer transition-all flex flex-col justify-between h-[100px] select-none ${target.is_enabled
                                                ? 'bg-primary/10 border-primary/30 shadow-[0_0_15px_rgba(var(--color-primary-rgb),0.1)]'
                                                : 'bg-surface-container border-outline-variant/10 hover:border-outline-variant/30 opacity-70'
                                            }`}
                                    >
                                        <div className="flex justify-between items-start">
                                            <span className={`material-symbols-outlined text-[20px] ${target.is_enabled ? 'text-primary' : 'text-on-surface-variant'}`}>
                                                {target.is_enabled ? 'visibility' : 'visibility_off'}
                                            </span>
                                            
                                            {isActivity && (
                                                <div className="relative group" onClick={(e) => e.stopPropagation()}>
                                                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant/50 hover:text-white cursor-help">
                                                        info
                                                    </span>
                                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block bg-[#0e1726] border border-primary/20 text-white text-[11px] p-2.5 rounded-lg shadow-xl w-56 z-50 text-center font-normal normal-case">
                                                        {ACTIVITY_DESCRIPTIONS[nameLower] || "Activity details"}
                                                    </div>
                                                </div>
                                            )}

                                            <div className={`w-8 h-4 rounded-full transition-colors relative ${target.is_enabled ? 'bg-primary' : 'bg-surface-variant'}`}>
                                                <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-transform ${target.is_enabled ? 'right-0.5' : 'left-0.5'}`}></div>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center mt-2 overflow-hidden">
                                            <span className={`font-bold text-[13px] truncate ${target.is_enabled ? 'text-white' : 'text-on-surface-variant'} ${!isActivity ? 'capitalize' : ''}`}>
                                                {ACTIVITY_DISPLAY_NAMES[nameLower] || target.name}
                                            </span>
                                            {!COCO_CLASSES.includes(nameLower) && !isActivity && (
                                                <button 
                                                    onClick={(e) => deleteTarget(e, target.name)}
                                                    className="text-on-surface-variant/50 hover:text-red-500 transition-colors"
                                                    title="Delete target"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>
        </Layout>
    );
}
