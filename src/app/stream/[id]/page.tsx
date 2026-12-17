"use client";

import { API_BASE_URL } from "@/config";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Layout from "@/components/Layout";

export default function StreamDetailPage({ params }: { params: { id: string } }) {
    const [stream, setStream] = useState<any>(null);
    const [detections, setDetections] = useState<any[]>([]);
    const [actions, setActions] = useState<any[]>([]);
    const [captions, setCaptions] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<"objects" | "plates" | "semantic" | "actions">("objects");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [filterQuery, setFilterQuery] = useState("");
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);

    const router = useRouter();

    const isPlate = (type: string) => {
        const t = type.toLowerCase();
        return t.includes("plate") || t.includes("licence");
    };
    const isAlert = (type: string) => {
        const t = type.toLowerCase();
        return t.includes("violence") || t.includes("weapon") || t.includes("fall") || t.includes("fire") || t.includes("smoke") || t.includes("pothole");
    };

    const loadStreamDetails = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/streams/${params.id}`);
            if (!res.ok) {
                throw new Error("Failed to load stream details.");
            }
            const data = await res.json();
            setStream(data);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const loadDetections = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/streams/${params.id}/detections`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    setDetections(data);
                }
            }

            // Fetch live action detections (pose/X3D)
            const actRes = await fetch(`${API_BASE_URL}/api/streams/${params.id}/actions`);
            if (actRes.ok) {
                const actData = await actRes.json();
                if (Array.isArray(actData)) {
                    setActions(actData);
                }
            }

            // Fetch live semantic captions
            const capRes = await fetch(`${API_BASE_URL}/api/streams/${params.id}/captions`);
            if (capRes.ok) {
                const capData = await capRes.json();
                if (Array.isArray(capData)) {
                    setCaptions(capData);
                }
            }
        } catch (err) {
            console.error("Failed to load live detections:", err);
        }
    };

    const toggleStreamAnalysis = async () => {
        if (!stream) return;
        try {
            const action = stream.status === "running" ? "stop" : "start";
            const res = await fetch(`${API_BASE_URL}/api/streams/${params.id}/${action}`, {
                method: "POST"
            });
            if (res.ok) {
                loadStreamDetails();
            } else {
                const data = await res.json();
                alert(data.detail || `Failed to ${action} stream`);
            }
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        loadStreamDetails();
        loadDetections();

        // Poll stream status and detections every 2 seconds
        const interval = setInterval(() => {
            loadStreamDetails();
            loadDetections();
        }, 2000);

        return () => clearInterval(interval);
    }, [params.id]);

    const handleExportCSV = () => {
        if (!stream) return;
        let csvContent = "";
        let fileName = "";

        if (activeTab === "objects") {
            const objects = detections.filter(d => !isPlate(d.object_type) && !isAlert(d.object_type));
            csvContent = "Event Time,Object Class,Confidence (%)\n" + 
                objects.map(d => `${new Date(d.timestamp_sec * 1000).toLocaleString()},${d.object_type},${(d.confidence * 100).toFixed(0)}`).join("\n");
            fileName = `${stream.name.replace(/\s+/g, '_')}_objects.csv`;
        } else if (activeTab === "plates") {
            const plates = detections.filter(d => isPlate(d.object_type));
            csvContent = "Event Time,License Plate/Type,Confidence (%)\n" + 
                plates.map(p => `${new Date(p.timestamp_sec * 1000).toLocaleString()},${p.object_type},${(p.confidence * 100).toFixed(0)}`).join("\n");
            fileName = `${stream.name.replace(/\s+/g, '_')}_plates.csv`;
        } else if (activeTab === "semantic") {
            csvContent = "Event Time,Semantic Caption\n" + 
                captions.map(c => `${new Date(c.created_at).toLocaleString()},${c.caption}`).join("\n");
            fileName = `${stream.name.replace(/\s+/g, '_')}_semantics.csv`;
        } else {
            const alerts = detections.filter(d => isAlert(d.object_type));
            csvContent = "Event Time,Anomaly Alert,Confidence (%)\n" + 
                alerts.map(a => `${new Date(a.timestamp_sec * 1000).toLocaleString()},${a.object_type},${(a.confidence * 100).toFixed(0)}`).join("\n");
            fileName = `${stream.name.replace(/\s+/g, '_')}_alerts.csv`;
        }
        
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", fileName);
        link.style.visibility = "hidden";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading) {
        return (
            <Layout activePage="upload">
                <div className="flex items-center justify-center h-screen bg-[#030914] text-white">
                    <div className="flex flex-col items-center gap-4">
                        <div className="w-12 h-12 rounded-full border-4 border-t-primary border-transparent animate-spin"></div>
                        <p className="text-sm font-semibold tracking-wider text-on-surface-variant">Connecting to live feed...</p>
                    </div>
                </div>
            </Layout>
        );
    }

    if (error || !stream) {
        return (
            <Layout activePage="upload">
                <div className="flex flex-col items-center justify-center h-screen bg-[#030914] text-white p-8">
                    <span className="material-symbols-outlined text-[64px] text-error mb-4">error</span>
                    <h2 className="text-2xl font-bold mb-2">Stream Offline</h2>
                    <p className="text-on-surface-variant text-sm mb-6">{error || "Could not retrieve camera stream metadata."}</p>
                    <button onClick={() => router.push("/")} className="bg-primary text-[#031525] px-6 py-3 rounded-full font-bold">
                        Return to Dashboard
                    </button>
                </div>
            </Layout>
        );
    }

    const isRunning = stream.status === "running";

    // Filtering detections based on tab
    const getFilteredDetections = () => {
        let items = [];

        if (activeTab === "objects") {
            items = detections.filter(d => !isPlate(d.object_type) && !isAlert(d.object_type));
        } else if (activeTab === "plates") {
            items = detections.filter(d => isPlate(d.object_type));
        } else {
            const hazardItems = detections.filter(d => isAlert(d.object_type));
            const poseItems = actions.map(a => ({
                id: a.id,
                object_type: a.action_class,
                track_id: a.track_id,
                timestamp_sec: a.start_timestamp_sec,
                confidence: a.confidence
            }));
            items = [...hazardItems, ...poseItems];
            items.sort((a, b) => b.timestamp_sec - a.timestamp_sec);
        }

        if (filterQuery.trim()) {
            const q = filterQuery.toLowerCase();
            items = items.filter(i => i.object_type.toLowerCase().includes(q));
        }

        return items;
    };

    const filteredDetections = getFilteredDetections();

    // Tab theme configuration
    const tabTheme = {
        objects: { active: 'bg-[#4285F4]', text: 'text-[#4285F4]', border: 'border-[#4285F4]/30', shadow: 'shadow-[0_0_12px_rgba(66,133,244,0.45)]' },
        plates: { active: 'bg-[#34A853]', text: 'text-[#34A853]', border: 'border-[#34A853]/30', shadow: 'shadow-[0_0_12px_rgba(52,168,83,0.45)]' },
        semantic: { active: 'bg-[#FBBC05]', text: 'text-[#FBBC05]', border: 'border-[#FBBC05]/30', shadow: 'shadow-[0_0_12px_rgba(251,188,5,0.45)]' },
        actions: { active: 'bg-[#E81123]', text: 'text-[#E81123]', border: 'border-[#E81123]/30', shadow: 'shadow-[0_0_12px_rgba(232,17,35,0.45)]' }
    }[activeTab] || { active: 'bg-primary', text: 'text-primary', border: 'border-primary/30', shadow: 'shadow-none' };

    return (
        <Layout activePage="upload">
            <div className="px-4 md:px-margin-desktop h-[calc(100vh-8rem)] -mt-4 overflow-hidden flex flex-col min-h-0 bg-[#030914]">
                
                {/* Header Section */}
                <header className="flex justify-between items-center mb-4 shrink-0 bg-surface-container/10 p-4 rounded-xl border border-outline-variant/10">
                    <div className="flex items-center gap-3">
                        <button onClick={() => router.push("/")} className="text-on-surface-variant hover:text-white transition-colors flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-variant">
                            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                        </button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-[18px] font-bold text-white leading-tight">{stream.name}</h1>
                                <span className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${isRunning ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-surface-variant text-on-surface-variant'}`}>
                                    {isRunning && <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping"></span>}
                                    {stream.status}
                                </span>
                            </div>
                            <p className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider mt-0.5">{stream.url}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button 
                            onClick={toggleStreamAnalysis}
                            className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${isRunning ? 'bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-400' : 'bg-primary text-[#031525] hover:shadow-[0_0_15px_rgba(164,230,255,0.4)]'}`}
                        >
                            <span className="material-symbols-outlined text-[16px]">{isRunning ? "stop" : "play_arrow"}</span>
                            {isRunning ? "Stop Analysis" : "Start Analysis"}
                        </button>
                    </div>
                </header>

                {/* Grid Content */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-grow min-h-0">
                    
                    {/* Live Stream Panel */}
                    <div className="lg:col-span-8 flex flex-col min-h-0 bg-surface-container/20 rounded-2xl border border-outline-variant/10 relative overflow-hidden">
                        <div className="flex-1 flex items-center justify-center bg-black relative">
                            {isRunning ? (
                                <img 
                                    src={`${API_BASE_URL}/api/streams/${params.id}/feed?t=${Date.now()}`}
                                    alt={stream.name}
                                    className="max-h-full max-w-full object-contain"
                                />
                            ) : (
                                <div className="text-center p-8 flex flex-col items-center gap-4">
                                    <div className="w-16 h-16 rounded-full bg-surface-variant/30 flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[32px] text-on-surface-variant/50">sensors_off</span>
                                    </div>
                                    <h3 className="text-base font-bold text-white">Stream Stopped</h3>
                                    <p className="text-xs text-on-surface-variant max-w-xs">Analysis is currently stopped. Click "Start Analysis" in the top bar to resume camera feed analytics.</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Detections sidebar */}
                    <div className="lg:col-span-4 flex flex-col min-h-0 glass-panel rounded-2xl border border-outline-variant/10">
                        {/* Tabs Navigation */}
                        <div className="flex border-b border-outline-variant/10 bg-surface-container-low/20 px-4 shrink-0 rounded-t-2xl">
                            <button 
                                onClick={() => { setActiveTab("objects"); setFilterQuery(""); }}
                                className={`flex-grow py-3 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                                    activeTab === "objects" 
                                        ? "border-primary text-primary" 
                                        : "border-transparent text-on-surface-variant hover:text-on-surface"
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">sell</span>
                                Objects ({detections.filter(d => !isPlate(d.object_type) && !isAlert(d.object_type)).length})
                            </button>
                            <button 
                                onClick={() => { setActiveTab("plates"); setFilterQuery(""); }}
                                className={`flex-grow py-3 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                                    activeTab === "plates" 
                                        ? "border-[#34A853] text-[#34A853]" 
                                        : "border-transparent text-on-surface-variant hover:text-on-surface"
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">badge</span>
                                Plates ({detections.filter(d => isPlate(d.object_type)).length})
                            </button>
                            <button 
                                onClick={() => { setActiveTab("semantic"); setFilterQuery(""); }}
                                className={`flex-grow py-3 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                                    activeTab === "semantic" 
                                        ? "border-[#FBBC05] text-[#FBBC05]" 
                                        : "border-transparent text-on-surface-variant hover:text-on-surface"
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">description</span>
                                Semantic ({captions.length})
                            </button>
                            <button 
                                onClick={() => { setActiveTab("actions"); setFilterQuery(""); }}
                                className={`flex-grow py-3 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                                    activeTab === "actions" 
                                        ? "border-[#E81123] text-[#E81123]" 
                                        : "border-transparent text-on-surface-variant hover:text-on-surface"
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">directions_run</span>
                                Alerts ({detections.filter(d => isAlert(d.object_type)).length + actions.length})
                            </button>
                        </div>

                        {/* Search & Export */}
                        <div className="p-3 border-b border-outline-variant/10 bg-surface-container/5 shrink-0 flex items-center gap-2">
                            <div className="relative flex-1">
                                <input 
                                    type="text" 
                                    placeholder="Filter by class..." 
                                    value={filterQuery}
                                    onChange={e => setFilterQuery(e.target.value)}
                                    className="w-full bg-[#0a1122]/60 border border-outline-variant/30 rounded-xl pl-8 pr-3 py-2 text-xs outline-none text-white focus:border-primary transition-colors"
                                />
                                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[14px]">search</span>
                            </div>
                            
                            <button 
                                onClick={handleExportCSV}
                                className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${tabTheme.border} ${tabTheme.text} hover:bg-surface-variant`}
                                title="Export CSV Logs"
                            >
                                <span className="material-symbols-outlined text-[16px]">download</span>
                            </button>
                        </div>

                        {/* Logs container */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar min-h-0 bg-[#060c18]/30">
                            {activeTab === "semantic" ? (
                                captions.length === 0 ? (
                                    <div className="text-center py-12 flex flex-col items-center gap-3">
                                        <span className="material-symbols-outlined text-[36px] text-on-surface-variant/30">find_in_page</span>
                                        <p className="text-xs text-on-surface-variant/50 font-medium">No semantic captions generated yet.</p>
                                    </div>
                                ) : (
                                    captions
                                        .filter(c => filterQuery ? c.caption.toLowerCase().includes(filterQuery.toLowerCase()) : true)
                                        .map((c) => (
                                            <div key={c.id} className={`p-3 bg-[#0a1122]/60 rounded-xl border transition-all ${tabTheme.border} flex justify-between items-center`}>
                                                <div className="flex flex-col gap-1 min-w-0">
                                                    <span className="text-[13px] font-bold text-white leading-normal">{c.caption}</span>
                                                    <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider">
                                                        {new Date(c.created_at).toLocaleTimeString()}
                                                    </span>
                                                </div>
                                            </div>
                                        ))
                                )
                            ) : filteredDetections.length === 0 ? (
                                <div className="text-center py-12 flex flex-col items-center gap-3">
                                    <span className="material-symbols-outlined text-[36px] text-on-surface-variant/30">find_in_page</span>
                                    <p className="text-xs text-on-surface-variant/50 font-medium">No live logs captured yet.</p>
                                </div>
                            ) : (
                                filteredDetections.map((det) => (
                                    <div key={det.id} className={`p-3 bg-[#0a1122]/60 rounded-xl border transition-all ${tabTheme.border} flex justify-between items-center`}>
                                        <div className="flex flex-col gap-1 min-w-0">
                                            <span className="text-sm font-bold text-white capitalize truncate">
                                                {det.object_type} {det.track_id !== null && det.track_id !== undefined ? `#${det.track_id}` : ""}
                                            </span>
                                            <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider">
                                                {new Date(det.timestamp_sec * 1000).toLocaleTimeString()}
                                            </span>
                                        </div>
                                        <div className="flex flex-col items-end shrink-0 gap-1.5">
                                            <span className={`text-xs font-bold ${tabTheme.text}`}>{(det.confidence * 100).toFixed(0)}%</span>
                                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-surface-variant/80 border border-outline-variant/10 rounded">
                                                Confidence High
                                            </span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </Layout>
    );
}
