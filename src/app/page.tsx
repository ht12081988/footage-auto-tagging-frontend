"use client";

import { API_BASE_URL } from "@/config";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Layout from "@/components/Layout";

export default function Home() {
    const [videos, setVideos] = useState<any[]>([]);
    const [streams, setStreams] = useState<any[]>([]);
    const [activeInputTab, setActiveInputTab] = useState<"file" | "stream">("file");
    const [streamName, setStreamName] = useState("");
    const [streamUrl, setStreamUrl] = useState("");
    const [connectingStream, setConnectingStream] = useState(false);
    const [stagedFile, setStagedFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");
    
    const [isDragOver, setIsDragOver] = useState(false);
    const [loading, setLoading] = useState(true);
    const [operatorModel, setOperatorModel] = useState("YOLOv8n");
    const [videoProgress, setVideoProgress] = useState<Record<number, number>>({});
    const [now, setNow] = useState(Date.now());
    const fileInputRef = useRef<HTMLInputElement>(null);
    
    const [processTags, setProcessTags] = useState(true);
    const [processOCR, setProcessOCR] = useState(true);
    const [processSemantic, setProcessSemantic] = useState(true);
    const [processZeroshot, setProcessZeroshot] = useState(false);
    const [processPose, setProcessPose] = useState(false);
    const [processX3D, setProcessX3D] = useState(false);
    const [processSAM3D, setProcessSAM3D] = useState(false);
    const [x3dFramerate, setX3dFramerate] = useState(15);
    const [rtdetrFramerate, setRtdetrFramerate] = useState(1);
    const [processFire, setProcessFire] = useState(false);
    const [processViolence, setProcessViolence] = useState(false);
    const [processWeapon, setProcessWeapon] = useState(false);
    const [processFall, setProcessFall] = useState(false);
    const [processPothole, setProcessPothole] = useState(false);
    const [filterPotholeOnRoad, setFilterPotholeOnRoad] = useState(false);
    const [potholeFramerate, setPotholeFramerate] = useState(1);
    const [customConfidence, setCustomConfidence] = useState(0.45);
    const [trackerType, setTrackerType] = useState("bytetrack.yaml");
    
    const router = useRouter();

    const formatTime = (ms: number) => {
        if (ms < 0) ms = 0;
        const totalSeconds = Math.floor(ms / 1000);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };

    const loadVideos = async () => {
        const opStr = localStorage.getItem("sentinel_operator");
        if (!opStr) {
            router.push("/login");
            return;
        }
        
        try {
            const operator = JSON.parse(opStr);
            if (operator.ai_model) setOperatorModel(operator.ai_model.split('.')[0].toUpperCase());
            
            // Fetch videos
            const res = await fetch(`${API_BASE_URL}/videos?operator_id=${operator.id}`);
            const data = await res.json();
            if (Array.isArray(data)) {
                setVideos(data);
            } else {
                setVideos([]);
            }

            // Fetch streams
            const streamsRes = await fetch(`${API_BASE_URL}/api/streams`);
            const streamsData = await streamsRes.json();
            if (Array.isArray(streamsData)) {
                setStreams(streamsData);
            } else {
                setStreams([]);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (typeof window !== "undefined") {
            const auth = localStorage.getItem("sentinel_auth");
            if (!auth) {
                router.push("/login");
                return;
            }
        }
        
        loadVideos();
        const timerInterval = setInterval(() => setNow(Date.now()), 1000);
        
        return () => {
            clearInterval(timerInterval);
        };
    }, [router]);

    // Only poll the list if there are active videos or active streams
    useEffect(() => {
        const hasActiveVideos = videos.some(v => v.status === 'processing' || v.status === 'uploading');
        const hasRunningStreams = streams.some(s => s.status === 'running');
        if (!hasActiveVideos && !hasRunningStreams) return;

        const interval = setInterval(loadVideos, 3000);
        return () => clearInterval(interval);
    }, [videos, streams]);

    // Poll progress for any actively processing videos every 2 seconds
    useEffect(() => {
        const processingVideos = videos.filter(v => v.status === 'processing');
        if (processingVideos.length === 0) return;

        const pollProgress = async () => {
            const updates: Record<number, number> = {};
            await Promise.all(processingVideos.map(async (v) => {
                try {
                    const res = await fetch(`${API_BASE_URL}/videos/${v.id}/progress`);
                    const data = await res.json();
                    updates[v.id] = data.progress_pct ?? 0;
                } catch {}
            }));
            setVideoProgress(prev => ({ ...prev, ...updates }));
        };

        pollProgress();
        const progressInterval = setInterval(pollProgress, 2000);
        return () => clearInterval(progressInterval);
    }, [videos]);

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFileSelect(e.dataTransfer.files[0]);
        }
    };

    const handleFileSelect = (selectedFile: File) => {
        if (selectedFile.name.endsWith(".mp4")) {
            setStagedFile(selectedFile);
            setError("");
        } else {
            setError("Only MP4 files are supported.");
        }
    };

    const handleUploadClick = async () => {
        if (!stagedFile) return;
        if (!processTags && !processOCR && !processSemantic && !processZeroshot && !processPose && !processX3D && !processFire && !processViolence && !processWeapon && !processFall && !processPothole) {
            setError("Please select at least one intelligence module to process this feed.");
            return;
        }

        setUploading(true);
        setError("");

        const formData = new FormData();
        formData.append("file", stagedFile);
        formData.append("process_tags", processTags.toString());
        formData.append("process_ocr", processOCR.toString());
        formData.append("process_semantic", processSemantic.toString());
        formData.append("process_zeroshot", processZeroshot.toString());
        formData.append("process_pose", processPose.toString());
        formData.append("process_x3d", processX3D.toString());
        formData.append("process_sam3d", processSAM3D.toString());
        formData.append("x3d_framerate", x3dFramerate.toString());
        formData.append("rtdetr_framerate", rtdetrFramerate.toString());
        formData.append("process_fire", processFire.toString());
        formData.append("process_violence", processViolence.toString());
        formData.append("process_weapon", processWeapon.toString());
        formData.append("process_fall", processFall.toString());
        formData.append("process_pothole", processPothole.toString());
        formData.append("filter_pothole_on_road", filterPotholeOnRoad.toString());
        formData.append("pothole_framerate", potholeFramerate.toString());
        formData.append("custom_confidence", customConfidence.toString());
        formData.append("tracker_type", trackerType);

        const opStr = localStorage.getItem("sentinel_operator");
        if (opStr) {
            const operator = JSON.parse(opStr);
            formData.append("operator_id", operator.id.toString());
        }

        try {
            const res = await fetch(`${API_BASE_URL}/upload`, {
                method: "POST",
                body: formData,
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.detail || "Upload failed");
            }
            await res.json();
            setStagedFile(null);
            loadVideos();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setUploading(false);
        }
    };

    const handleConnectStream = async () => {
        if (!streamName.trim() || !streamUrl.trim()) {
            setError("Please fill in both Camera Name and Stream URL.");
            return;
        }

        if (!processTags && !processOCR && !processSemantic && !processZeroshot && !processPose && !processX3D && !processFire && !processViolence && !processWeapon && !processFall && !processPothole) {
            setError("Please select at least one intelligence module for this stream.");
            return;
        }

        setConnectingStream(true);
        setError("");

        const opStr = localStorage.getItem("sentinel_operator");
        let operatorId = "";
        if (opStr) {
            operatorId = JSON.parse(opStr).id;
        }

        try {
            const createRes = await fetch(`${API_BASE_URL}/api/streams`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: streamName,
                    url: streamUrl,
                    operator_id: operatorId,
                    process_tags: processTags,
                    process_ocr: processOCR,
                    process_semantic: processSemantic,
                    process_zeroshot: processZeroshot,
                    process_pose: processPose,
                    process_x3d: processX3D,
                    x3d_framerate: x3dFramerate,
                    rtdetr_framerate: rtdetrFramerate,
                    process_fire: processFire,
                    process_violence: processViolence,
                    process_weapon: processWeapon,
                    process_fall: processFall,
                    process_pothole: processPothole,
                    filter_pothole_on_road: filterPotholeOnRoad,
                    pothole_framerate: potholeFramerate,
                    custom_confidence: customConfidence,
                    tracker_type: trackerType
                })
            });

            if (!createRes.ok) {
                const errData = await createRes.json();
                throw new Error(errData.detail || "Failed to create stream");
            }

            const stream = await createRes.json();

            // Auto-start stream analysis
            const startRes = await fetch(`${API_BASE_URL}/api/streams/${stream.id}/start`, {
                method: "POST"
            });

            if (!startRes.ok) {
                console.error("Failed to automatically start stream analysis");
            }

            setStreamName("");
            setStreamUrl("");
            loadVideos();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setConnectingStream(false);
        }
    };

    const toggleStreamAnalysis = async (streamId: string, currentStatus: string) => {
        try {
            const action = currentStatus === "running" ? "stop" : "start";
            const res = await fetch(`${API_BASE_URL}/api/streams/${streamId}/${action}`, {
                method: "POST"
            });
            if (res.ok) {
                loadVideos();
            } else {
                const data = await res.json();
                alert(data.detail || `Failed to ${action} stream`);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleDeleteStream = async (streamId: string) => {
        if (window.confirm("Are you sure you want to delete this camera stream and all its logs?")) {
            try {
                const res = await fetch(`${API_BASE_URL}/api/streams/${streamId}`, {
                    method: "DELETE"
                });
                if (res.ok) {
                    loadVideos();
                } else {
                    const data = await res.json();
                    alert(data.detail || "Failed to delete stream");
                }
            } catch (err) {
                console.error(err);
            }
        }
    };

    const cancelProcessing = async (videoId: number) => {
        const confirmed = window.confirm("Are you sure you want to cancel the processing for this video feed?");
        if (confirmed) {
            try {
                const res = await fetch(`${API_BASE_URL}/videos/${videoId}/cancel`, {
                    method: "POST"
                });
                if (res.ok) {
                    loadVideos();
                } else {
                    const data = await res.json();
                    alert(data.detail || "Failed to cancel processing");
                }
            } catch (err) {
                console.error("Failed to cancel processing:", err);
                alert("An error occurred while requesting cancellation.");
            }
        }
    };

    return (
        <Layout activePage="upload">
            <div className="px-4 md:px-margin-desktop h-[calc(100vh-8rem)] -mt-4 overflow-hidden flex flex-col min-h-0">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-full min-h-0">
                    {/* Left Column - Pipeline Section */}
                    <aside className="lg:col-span-4 xl:col-span-3 h-full min-h-0">
                        {/* Processing Options - Premium UI */}
                        <div className="glass-panel rounded-xl border border-outline-variant/30 flex flex-col relative h-full min-h-0">
                            <div className="p-4 border-b border-outline-variant/30 flex justify-between items-center bg-surface-container/50 rounded-t-xl shrink-0">
                                <h2 className="text-sm font-bold text-on-surface">Processing Pipelines</h2>
                                <span className="text-[10px] font-bold tracking-widest text-primary uppercase px-2 py-1 bg-primary/10 border border-primary/20 rounded">
                                    Select Models
                                </span>
                            </div>
                            <div className="p-5 flex flex-col gap-3 overflow-y-auto custom-scrollbar flex-1 min-h-0">
                                {/* Object Tagging */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processTags ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processTags} onChange={e => {setProcessTags(e.target.checked); if(!e.target.checked) setProcessOCR(false);}} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processTags ? 'check_circle' : 'sell'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Object Tagging</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">{operatorModel}</span>
                                    </div>
                                </label>

                                {/* Object Tagging Framerate Config (Only show if enabled) */}
                                {processTags && (
                                    <div className="bg-surface-container/30 border border-outline-variant/10 rounded-xl p-3 px-4 flex flex-col gap-2 -mt-1 ml-4 shadow-inner">
                                        <div className="flex justify-between items-center">
                                            <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Detection Rate</span>
                                            <span className="text-[12px] font-mono text-primary font-bold">{rtdetrFramerate} FPS</span>
                                        </div>
                                        <input 
                                            type="range" 
                                            min="1" max="10" step="1" 
                                            value={rtdetrFramerate} 
                                            onChange={(e) => setRtdetrFramerate(parseInt(e.target.value))}
                                            className="w-full accent-primary h-1 bg-surface-variant rounded-full appearance-none outline-none cursor-pointer"
                                        />
                                        <div className="flex justify-between text-[9px] text-on-surface-variant/50 px-1">
                                            <span>1 FPS (Fast)</span>
                                            <span>10 FPS (Precise)</span>
                                        </div>
                                    </div>
                                )}

                                {/* OCR */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${!processTags ? 'opacity-40 cursor-not-allowed bg-surface-container/30 border-outline-variant/10 text-on-surface-variant' : processOCR ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processOCR} onChange={e => setProcessOCR(e.target.checked)} className="hidden" disabled={!processTags} />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processOCR ? 'check_circle' : 'pin'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Licence Plates</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">EasyOCR</span>
                                    </div>
                                </label>

                                {/* Semantics */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processSemantic ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processSemantic} onChange={e => setProcessSemantic(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processSemantic ? 'check_circle' : 'psychology'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Generate Semantics</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">PaliGemma</span>
                                    </div>
                                </label>

                                {/* Zero-Shot */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processZeroshot ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processZeroshot} onChange={e => setProcessZeroshot(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processZeroshot ? 'check_circle' : 'radar'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Zero-Shot Targets</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">GLIP / CLIP</span>
                                    </div>
                                </label>

                                {/* Pose Estimator (RTMPose) */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${!processTags ? 'opacity-40 cursor-not-allowed bg-surface-container/30 border-outline-variant/10 text-on-surface-variant' : processPose ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processPose} onChange={e => setProcessPose(e.target.checked)} className="hidden" disabled={!processTags} />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processPose ? 'check_circle' : 'accessibility_new'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Pose & Posture Rules (RTMPose)</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">Joint angles & rules engine</span>
                                    </div>
                                </label>

                                {/* Temporal Classifier (X3D) */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${!processTags ? 'opacity-40 cursor-not-allowed bg-surface-container/30 border-outline-variant/10 text-on-surface-variant' : processX3D ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processX3D} onChange={e => setProcessX3D(e.target.checked)} className="hidden" disabled={!processTags} />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processX3D ? 'check_circle' : 'directions_run'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Temporal Classifier (X3D)</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">Neural motion action detection</span>
                                    </div>
                                </label>
                                
                                {/* X3D Framerate Config (Only show if X3D is enabled) */}
                                {processX3D && (
                                    <div className="bg-surface-container/30 border border-outline-variant/10 rounded-xl p-3 px-4 flex flex-col gap-2 -mt-1 ml-4 shadow-inner">
                                        <div className="flex justify-between items-center">
                                            <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">X3D Extract Rate</span>
                                            <span className="text-[12px] font-mono text-primary font-bold">{x3dFramerate} FPS</span>
                                        </div>
                                        <input 
                                            type="range" 
                                            min="5" max="30" step="1" 
                                            value={x3dFramerate} 
                                            onChange={(e) => setX3dFramerate(parseInt(e.target.value))}
                                            className="w-full accent-primary h-1 bg-surface-variant rounded-full appearance-none outline-none cursor-pointer"
                                        />
                                        <div className="flex justify-between text-[9px] text-on-surface-variant/50 px-1">
                                            <span>5 FPS (Performance)</span>
                                            <span>30 FPS (Precision)</span>
                                        </div>
                                    </div>
                                )}

                                {/* SAM 3D Body Mesh & Pose */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processSAM3D ? 'bg-gradient-to-r from-[#00E5FF] to-[#00B4D8] text-[#031525] shadow-[0_0_20px_rgba(0,229,255,0.4)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-[#00E5FF]/50'}`}>
                                    <input type="checkbox" checked={processSAM3D} onChange={e => setProcessSAM3D(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processSAM3D ? 'check_circle' : 'view_in_ar'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>SAM 3D Body Mesh & Pose</span>
                                        <span className="text-[10px] font-normal opacity-80 uppercase tracking-wide">3D HMR • 70 Joints • Mocap</span>
                                    </div>
                                </label>

                                {/* Fire & Smoke */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processFire ? 'bg-gradient-to-r from-primary to-[#60d6ff] text-[#031525] shadow-[0_0_20px_rgba(164,230,255,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-primary/50'}`}>
                                    <input type="checkbox" checked={processFire} onChange={e => setProcessFire(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processFire ? 'check_circle' : 'local_fire_department'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Detect Fire & Smoke</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">YOLO Fire/Smoke</span>
                                    </div>
                                </label>

                                <div className="h-px bg-outline-variant/10 my-2"></div>

                                {/* Violence */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processViolence ? 'bg-gradient-to-r from-error to-[#ff8e8e] text-on-error shadow-[0_0_15px_rgba(255,142,142,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-error/50'}`}>
                                    <input type="checkbox" checked={processViolence} onChange={e => setProcessViolence(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processViolence ? 'check_circle' : 'sports_martial_arts'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Detect Violence</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">YOLO Violence</span>
                                    </div>
                                </label>

                                {/* Weapon */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processWeapon ? 'bg-gradient-to-r from-error to-[#ff8e8e] text-on-error shadow-[0_0_15px_rgba(255,142,142,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-error/50'}`}>
                                    <input type="checkbox" checked={processWeapon} onChange={e => setProcessWeapon(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processWeapon ? 'check_circle' : 'hardware'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Detect Weapon</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">YOLO Weapon</span>
                                    </div>
                                </label>

                                {/* Fall */}
                                <label className={`flex items-center gap-3 cursor-pointer text-[13px] font-bold px-4 py-3 rounded-xl border transition-all duration-300 select-none ${processFall ? 'bg-gradient-to-r from-error to-[#ff8e8e] text-on-error shadow-[0_0_15px_rgba(255,142,142,0.3)] border-transparent scale-[1.02]' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-error/50'}`}>
                                    <input type="checkbox" checked={processFall} onChange={e => setProcessFall(e.target.checked)} className="hidden" />
                                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start">{processFall ? 'check_circle' : 'personal_injury'}</span>
                                    <div className="flex flex-col gap-0.5">
                                        <span>Detect Fall</span>
                                        <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">YOLO Fall</span>
                                    </div>
                                </label>

                                {/* Pothole */}
                                <div className={`flex flex-col gap-2 p-3 rounded-xl border transition-all duration-300 ${processPothole ? 'bg-gradient-to-r from-error/10 to-[#ff8e8e]/10 border-error/30' : 'bg-surface-container/50 border-outline-variant/30 text-on-surface-variant hover:bg-surface-variant hover:border-error/50'}`}>
                                    <label className="flex items-center gap-3 cursor-pointer text-[13px] font-bold select-none">
                                        <input type="checkbox" checked={processPothole} onChange={e => setProcessPothole(e.target.checked)} className="hidden" />
                                        <span className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 self-start ${processPothole ? 'text-error' : ''}`}>{processPothole ? 'check_circle' : 'warning'}</span>
                                        <div className="flex flex-col gap-0.5">
                                            <span className={processPothole ? 'text-error' : ''}>Detect Potholes</span>
                                            <span className="text-[10px] font-normal opacity-70 uppercase tracking-wide">YOLO Pothole</span>
                                        </div>
                                    </label>
                                    
                                    {processPothole && (
                                        <>
                                            <div className="bg-surface-container/30 border border-outline-variant/10 rounded-lg p-2 px-3 flex flex-col gap-1.5 mt-1 ml-7 shadow-inner">
                                                <div className="flex justify-between items-center">
                                                    <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Detection Rate</span>
                                                    <span className="text-[11px] font-mono text-error font-bold">{potholeFramerate} FPS</span>
                                                </div>
                                                <input 
                                                    type="range" 
                                                    min="1" max="10" step="1" 
                                                    value={potholeFramerate} 
                                                    onChange={(e) => setPotholeFramerate(parseInt(e.target.value))}
                                                    className="w-full accent-error h-1 bg-surface-variant rounded-full appearance-none outline-none cursor-pointer"
                                                />
                                            </div>
                                            
                                            <label className="flex items-center gap-2 cursor-pointer text-[11px] font-bold ml-7 mt-2 select-none">
                                                <input type="checkbox" checked={filterPotholeOnRoad} onChange={e => setFilterPotholeOnRoad(e.target.checked)} className="accent-error w-3 h-3" />
                                                <span className="text-on-surface-variant">Strict Off-Road Filtering (SegFormer)</span>
                                            </label>
                                        </>
                                    )}
                                </div>

                                <div className="h-px bg-outline-variant/10 my-2"></div>

                                {/* Global Confidence Slider */}
                                <div className="bg-surface-container/30 border border-outline-variant/10 rounded-xl p-3 px-4 flex flex-col gap-2 shadow-inner">
                                    <div className="flex justify-between items-center">
                                        <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Confidence Threshold</span>
                                        <span className="text-[12px] font-mono text-primary font-bold">{(customConfidence * 100).toFixed(0)}%</span>
                                    </div>
                                    <input 
                                        type="range" 
                                        min="0.05" max="0.95" step="0.05" 
                                        value={customConfidence} 
                                        onChange={(e) => setCustomConfidence(parseFloat(e.target.value))}
                                        className="w-full accent-primary h-1 bg-surface-variant rounded-full appearance-none outline-none cursor-pointer"
                                    />
                                    <div className="flex justify-between text-[9px] text-on-surface-variant/50 px-1">
                                        <span>5% (Sensitive)</span>
                                        <span>95% (Strict)</span>
                                    </div>
                                </div>

                                {/* Tracker Selection */}
                                <div className="flex flex-col gap-2">
                                    <span className="text-[12px] font-bold text-on-surface-variant tracking-wider uppercase">Tracking Algorithm:</span>
                                    <div className="relative">
                                        <select 
                                            className="w-full bg-surface-container-highest text-on-surface text-[13px] px-4 py-3 pr-8 rounded-xl outline-none border border-outline-variant/30 focus:border-primary transition-colors cursor-pointer appearance-none font-bold"
                                            value={trackerType}
                                            onChange={(e) => setTrackerType(e.target.value)}
                                        >
                                            <option value="bytetrack.yaml">ByteTrack (Fast)</option>
                                            <option value="botsort.yaml">BoT-SORT (Accurate / ReID)</option>
                                        </select>
                                        <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-[16px] pointer-events-none text-on-surface-variant">expand_more</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </aside>

                    {/* Right Column - Upload & Recent */}
                    <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-6 h-full overflow-hidden min-h-0">
                        {/* Upload Zone */}
                        <section className="shrink-0 flex flex-col gap-3">
                            <div className="flex gap-2 bg-surface-container/30 border border-outline-variant/30 rounded-xl p-1 self-start">
                                <button 
                                    onClick={() => { setActiveInputTab("file"); setError(""); }}
                                    className={`px-6 py-2 rounded-lg font-bold text-xs transition-all ${activeInputTab === "file" ? "bg-primary text-[#031525] shadow" : "text-on-surface-variant hover:text-white"}`}
                                >
                                    Upload Video File
                                </button>
                                <button 
                                    onClick={() => { setActiveInputTab("stream"); setError(""); }}
                                    className={`px-6 py-2 rounded-lg font-bold text-xs transition-all ${activeInputTab === "stream" ? "bg-primary text-[#031525] shadow" : "text-on-surface-variant hover:text-white"}`}
                                >
                                    Connect Live CCTV
                                </button>
                            </div>

                            {activeInputTab === "file" ? (
                                <div 
                                    className={`glass-panel rounded-xl h-[320px] flex flex-col items-center justify-center border-dashed border-2 transition-all group relative overflow-hidden ${isDragOver ? 'border-primary bg-primary-container/5 scale-[1.02]' : 'border-outline-variant/30'} ${!stagedFile && !uploading ? 'cursor-pointer hover:border-primary/50' : ''}`}
                                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(true); }}
                                    onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(true); }}
                                    onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(false); }}
                                    onDrop={handleDrop}
                                    onClick={() => fileInputRef.current?.click()}
                                    style={{background: "rgba(19, 27, 46, 0.6)", backdropFilter: "blur(12px)"}}
                                >
                                    <div className="absolute inset-0 opacity-5 pointer-events-none" style={{backgroundImage: "radial-gradient(#a4e6ff 1px, transparent 1px)", backgroundSize: "20px 20px"}}></div>
                                    
                                    <div className="z-10 flex flex-col items-center text-center px-12">
                                        {!stagedFile && !uploading && (
                                            <>
                                                <div className="w-20 h-20 rounded-full bg-primary-container/10 border border-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                                                    <span className="material-symbols-outlined text-[40px] text-primary">cloud_upload</span>
                                                </div>
                                                <h2 className="text-[24px] font-bold text-on-surface mb-3">
                                                    Drop raw feed here
                                                </h2>
                                                <p className="text-on-surface-variant mb-8 text-[14px]">
                                                    Drag and drop MP4 surveillance files or browse your local directory to begin neural mapping.
                                                </p>
                                                <button className="bg-primary text-[#031525] px-8 py-3 rounded-full font-bold flex items-center gap-2 hover:shadow-[0_0_20px_rgba(164,230,255,0.4)] active:scale-95 transition-all">
                                                    <span className="material-symbols-outlined">attachment</span>
                                                    Select MP4
                                                </button>
                                            </>
                                        )}

                                        {stagedFile && !uploading && (
                                            <>
                                                <div className="w-20 h-20 rounded-full bg-primary-container/20 border border-primary/40 flex items-center justify-center mb-6">
                                                    <span className="material-symbols-outlined text-[40px] text-primary">video_file</span>
                                                </div>
                                                <h2 className="text-[20px] font-bold text-primary mb-2 max-w-full truncate px-4">
                                                    {stagedFile.name}
                                                </h2>
                                                <p className="text-on-surface-variant mb-8 text-[14px]">
                                                    {(stagedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready for Intelligence Extraction
                                                </p>
                                                
                                                <div className="flex gap-4">
                                                    <button onClick={(e) => { e.stopPropagation(); setStagedFile(null); }} className="bg-surface-variant text-on-surface px-6 py-3 rounded-full font-bold hover:bg-surface-container-highest transition-colors">
                                                        Cancel
                                                    </button>
                                                    <button onClick={(e) => { e.stopPropagation(); handleUploadClick(); }} className="bg-primary text-[#031525] px-8 py-3 rounded-full font-bold flex items-center gap-2 hover:shadow-[0_0_20px_rgba(164,230,255,0.4)] active:scale-95 transition-all">
                                                        <span className="material-symbols-outlined">memory</span>
                                                        Start Processing
                                                    </button>
                                                </div>
                                            </>
                                        )}

                                        {uploading && (
                                            <>
                                                <div className="w-20 h-20 rounded-full bg-primary-container/10 border border-primary/20 flex items-center justify-center mb-6">
                                                    <span className="material-symbols-outlined text-[40px] text-primary animate-bounce">cloud_upload</span>
                                                </div>
                                                <h2 className="text-[24px] font-bold text-on-surface mb-3">
                                                    Transmitting to Core...
                                                </h2>
                                                <p className="text-on-surface-variant text-[14px]">
                                                    Please wait while the neural mapping initializes.
                                                </p>
                                            </>
                                        )}
                                    </div>
                                    
                                    <input 
                                        type="file" 
                                        className="hidden" 
                                        accept="video/mp4" 
                                        ref={fileInputRef}
                                        onChange={(e) => {
                                            if (e.target.files && e.target.files.length > 0) {
                                                handleFileSelect(e.target.files[0]);
                                            }
                                        }} 
                                    />

                                    <div className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-primary/30"></div>
                                    <div className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-primary/30"></div>
                                    <div className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-primary/30"></div>
                                    <div className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-primary/30"></div>
                                </div>
                            ) : (
                                <div 
                                    className="glass-panel rounded-xl h-[320px] flex flex-col items-center justify-center border border-outline-variant/30 relative overflow-hidden p-6"
                                    style={{background: "rgba(19, 27, 46, 0.6)", backdropFilter: "blur(12px)"}}
                                >
                                    <div className="absolute inset-0 opacity-5 pointer-events-none" style={{backgroundImage: "radial-gradient(#a4e6ff 1px, transparent 1px)", backgroundSize: "20px 20px"}}></div>
                                    <div className="z-10 w-full max-w-lg flex flex-col gap-4">
                                        <div className="text-center mb-1">
                                            <h3 className="text-[20px] font-bold text-on-surface">Connect CCTV Live Stream</h3>
                                            <p className="text-xs text-on-surface-variant">Analyze local or public IP cameras in real-time</p>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <label className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Camera Name</label>
                                            <input 
                                                type="text"
                                                placeholder="e.g. Front Gate Camera"
                                                value={streamName}
                                                onChange={(e) => setStreamName(e.target.value)}
                                                className="w-full bg-[#0a1122]/50 border border-outline-variant/30 rounded-xl px-4 py-2.5 text-xs outline-none text-white focus:border-primary transition-colors"
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <label className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Stream URL (RTSP / HLS / Test URL)</label>
                                            <input 
                                                type="text"
                                                placeholder="rtsp://... or http://.../stream.m3u8"
                                                value={streamUrl}
                                                onChange={(e) => setStreamUrl(e.target.value)}
                                                className="w-full bg-[#0a1122]/50 border border-outline-variant/30 rounded-xl px-4 py-2.5 text-xs outline-none text-white focus:border-primary transition-colors"
                                            />
                                        </div>
                                        <button 
                                            onClick={handleConnectStream}
                                            disabled={connectingStream}
                                            className="w-full bg-primary text-[#031525] py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(164,230,255,0.4)] active:scale-[0.98] transition-all disabled:opacity-50 text-xs"
                                        >
                                            <span className="material-symbols-outlined text-[16px]">{connectingStream ? 'sync' : 'sensors'}</span>
                                            {connectingStream ? 'Connecting Camera...' : 'Connect & Start Analysis'}
                                        </button>
                                    </div>
                                    <div className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-primary/30"></div>
                                    <div className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-primary/30"></div>
                                    <div className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-primary/30"></div>
                                    <div className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-primary/30"></div>
                                </div>
                            )}
                            
                            {error && <div className="mt-4 p-3 bg-error-container/20 border border-error/50 rounded-lg text-error text-sm">{error}</div>}
                        </section>                        {/* Recent Uploads / Status */}
                        <section className="flex-1 overflow-hidden flex flex-col min-h-0">
                            <div className="glass-panel rounded-xl p-4 overflow-hidden h-full flex flex-col min-h-0" style={{background: "rgba(19, 27, 46, 0.6)", backdropFilter: "blur(12px)", border: "1px solid rgba(255, 255, 255, 0.1)"}}>
                                <div className="flex items-center justify-between mb-4 shrink-0">
                                    <div className="flex items-center gap-3">
                                        <h3 className="text-[16px] font-bold">Recent Uploads & Streams</h3>
                                        <span className="font-mono text-[12px] px-2 py-0.5 bg-surface-variant rounded border border-outline-variant/20">
                                            {videos.filter(v => v.status === 'uploading' || v.status === 'processing').length + streams.filter(s => s.status === 'running').length} ACTIVE
                                        </span>
                                    </div>
                                    <button className="text-[10px] font-bold text-on-surface-variant hover:text-on-surface transition-colors uppercase tracking-widest flex items-center gap-1" onClick={() => router.push('/archives')}>
                                        View Full History &gt;
                                    </button>
                                </div>
                                <div className="space-y-3 overflow-y-auto pr-2 custom-scrollbar flex-1 min-h-0">
                                    
                                    {videos.length === 0 && streams.length === 0 && (
                                        <div className="text-center p-6 border border-dashed border-outline-variant/20 rounded-lg">
                                            <p className="text-on-surface-variant/50 text-sm">No feeds or cameras connected.</p>
                                        </div>
                                    )}

                                    {(() => {
                                        const combinedFeeds = [
                                            ...streams.map(s => ({ ...s, isStream: true, filename: s.name })),
                                            ...videos.map(v => ({ ...v, isStream: false }))
                                        ];
                                        combinedFeeds.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

                                        return combinedFeeds.map(feed => {
                                            if (feed.isStream) {
                                                const isRunning = feed.status === 'running';
                                                return (
                                                    <div 
                                                        key={feed.id} 
                                                        className="bg-[#0a1122]/40 rounded-lg p-3 border border-outline-variant/10 cursor-pointer hover:bg-surface-variant/30 transition-colors" 
                                                        onClick={() => router.push('/stream/' + feed.id)}
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            <div className="w-12 h-12 rounded bg-[#0a1122] flex items-center justify-center relative overflow-hidden shrink-0 border border-outline-variant/20">
                                                                {isRunning ? (
                                                                    <>
                                                                        <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-600 rounded-full animate-ping"></span>
                                                                        <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-600 rounded-full"></span>
                                                                        <span className="material-symbols-outlined text-red-500 animate-pulse text-xl">sensors</span>
                                                                    </>
                                                                ) : (
                                                                    <span className="material-symbols-outlined text-on-surface-variant/50 text-xl">sensors_off</span>
                                                                )}
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-start gap-2">
                                                                    <h4 className="text-[14px] font-semibold truncate flex-grow text-white">{feed.filename}</h4>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <span className={`font-mono text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${isRunning ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-surface-variant text-on-surface-variant border border-outline-variant/20'}`}>
                                                                            {feed.status}
                                                                        </span>
                                                                        
                                                                        {/* Start/Stop Button */}
                                                                        <button
                                                                            onClick={(e) => { 
                                                                                e.stopPropagation(); 
                                                                                toggleStreamAnalysis(feed.id, feed.status); 
                                                                            }}
                                                                            className={`flex items-center justify-center w-6 h-6 rounded border transition-colors ${isRunning ? 'bg-amber-500/10 hover:bg-amber-500/35 border-amber-500/20 hover:border-amber-500 text-amber-500' : 'bg-primary/10 hover:bg-primary/30 border-primary/20 hover:border-primary text-primary'}`}
                                                                            title={isRunning ? "Stop Stream Analysis" : "Start Stream Analysis"}
                                                                        >
                                                                            <span className="material-symbols-outlined text-[14px]">
                                                                                {isRunning ? "stop" : "play_arrow"}
                                                                            </span>
                                                                        </button>

                                                                        {/* Delete Button */}
                                                                        <button
                                                                            onClick={(e) => { 
                                                                                e.stopPropagation(); 
                                                                                handleDeleteStream(feed.id); 
                                                                            }}
                                                                            className="flex items-center justify-center w-6 h-6 bg-error/15 hover:bg-error/35 text-error rounded border border-error/20 hover:border-error transition-colors"
                                                                            title="Delete Stream"
                                                                        >
                                                                            <span className="material-symbols-outlined text-[14px]">delete</span>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                <div className="w-full h-0.5 bg-surface-variant/20 rounded-full mt-2">
                                                                    <div className={`h-full w-full ${isRunning ? 'bg-red-500/50 animate-pulse' : 'bg-outline-variant/30'}`}></div>
                                                                </div>
                                                                <p className="font-mono text-[9px] text-on-surface-variant mt-2 uppercase tracking-widest truncate">
                                                                    {feed.url}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            // Offline/MP4 video files
                                            const video = feed;
                                            if (video.status === 'uploading') {
                                                return (
                                                    <div key={video.id} className="bg-surface-container rounded-lg p-3 border border-outline-variant/10 relative group cursor-pointer" onClick={() => router.push('/video/' + video.id)}>
                                                        <div className="flex items-start gap-3">
                                                            <div className="w-12 h-12 rounded bg-surface-variant flex items-center justify-center relative overflow-hidden">
                                                                <div className="absolute inset-0 bg-primary/20 animate-pulse"></div>
                                                                <span className="material-symbols-outlined text-primary">upload</span>
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-start gap-2">
                                                                    <h4 className="text-[14px] font-semibold truncate flex-grow">{video.filename}</h4>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <span className="font-mono text-[12px] text-primary font-bold">In Progress</span>
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); cancelProcessing(video.id); }}
                                                                            className="flex items-center justify-center w-5 h-5 bg-error/15 hover:bg-error/30 text-error rounded border border-error/20 hover:border-error transition-colors"
                                                                            title="Cancel Processing"
                                                                        >
                                                                            <span className="material-symbols-outlined text-[12px] font-bold">close</span>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                <div className="w-full h-1 bg-surface-variant rounded-full mt-2 overflow-hidden">
                                                                    <div className="h-full bg-primary transition-all duration-500 w-1/2 shadow-[0_0_15px_rgba(76,214,255,0.3)]"></div>
                                                                </div>
                                                                <p className="font-mono text-[10px] text-on-surface-variant mt-2 uppercase tracking-widest">Uploading to Cloud Node</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (video.status === 'processing') {
                                                const pct = videoProgress[video.id] ?? 0;
                                                return (
                                                    <div key={video.id} className="bg-surface-container rounded-lg p-3 border border-primary/20 relative shadow-[0_0_15px_rgba(76,214,255,0.15)] cursor-pointer" onClick={() => router.push('/video/' + video.id)}>
                                                        <div className="flex items-start gap-3">
                                                            <div className="w-12 h-12 rounded bg-surface-variant flex items-center justify-center relative overflow-hidden">
                                                                <span className="material-symbols-outlined text-tertiary-fixed-dim opacity-50">smart_toy</span>
                                                                <div className="absolute inset-0 flex items-center justify-center">
                                                                    <div className="w-8 h-8 rounded-full border-2 border-t-tertiary-fixed-dim border-transparent animate-spin"></div>
                                                                </div>
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-start gap-2">
                                                                    <h4 className="text-[14px] font-semibold truncate flex-grow">{video.filename}</h4>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <div className="flex items-center gap-1">
                                                                            <div className="w-1.5 h-1.5 rounded-full bg-tertiary-fixed-dim animate-pulse"></div>
                                                                            <span className="font-mono text-[12px] text-tertiary-fixed-dim font-bold">ANALYZING</span>
                                                                        </div>
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); cancelProcessing(video.id); }}
                                                                            className="flex items-center justify-center w-5 h-5 bg-error/15 hover:bg-error/30 text-error rounded border border-error/20 hover:border-error transition-colors"
                                                                            title="Cancel Processing"
                                                                        >
                                                                            <span className="material-symbols-outlined text-[12px] font-bold">close</span>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center gap-2 mt-2">
                                                                    <div className="flex-1 h-1.5 bg-surface-variant rounded-full overflow-hidden">
                                                                        <div 
                                                                            className="h-full bg-tertiary-fixed-dim rounded-full shadow-[0_0_8px_rgba(76,214,255,0.5)] transition-all duration-700"
                                                                            style={{ width: `${pct}%` }}
                                                                        ></div>
                                                                    </div>
                                                                    <span className="font-mono text-[11px] text-tertiary-fixed-dim font-bold tabular-nums w-8 text-right">{pct}%</span>
                                                                </div>
                                                                <div className="flex justify-between items-center mt-1.5">
                                                                    <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
                                                                        Processing AI tags: {video.process_zeroshot || video.process_semantic ? `PaliGemma + ${operatorModel}` : operatorModel}
                                                                    </p>
                                                                    <span className="font-mono text-[11px] text-tertiary-fixed-dim bg-tertiary-fixed-dim/10 px-1.5 py-0.5 rounded border border-tertiary-fixed-dim/20">
                                                                        {formatTime(now - new Date(video.created_at + 'Z').getTime())}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (video.status === 'cancelled') {
                                                return (
                                                    <div key={video.id} className="bg-surface-container/50 rounded-lg p-3 border border-outline-variant/20 relative group hover:border-outline-variant/40 transition-colors">
                                                        <div className="flex items-start gap-3">
                                                            <div className="w-12 h-12 rounded bg-surface-variant/30 flex items-center justify-center">
                                                                <span className="material-symbols-outlined text-on-surface-variant/70">cancel</span>
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-start">
                                                                    <h4 className="text-[14px] font-semibold truncate text-on-surface-variant/80">{video.filename}</h4>
                                                                    <span className="font-mono text-[11px] text-on-surface-variant bg-surface-variant px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">CANCELLED</span>
                                                                </div>
                                                                <p className="text-[11px] text-on-surface-variant/60 mt-1.5">Processing cancelled by operator</p>
                                                                <div className="flex gap-4 mt-2">
                                                                    <button className="text-[11px] text-on-surface-variant hover:text-white transition-colors font-bold uppercase" onClick={() => router.push('/video/' + video.id)}>Details</button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (video.status === 'failed') {
                                                return (
                                                    <div key={video.id} className="bg-error-container/10 rounded-lg p-3 border border-error/20">
                                                        <div className="flex items-start gap-3">
                                                            <div className="w-12 h-12 rounded bg-error/10 flex items-center justify-center">
                                                                <span className="material-symbols-outlined text-error">warning</span>
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-start">
                                                                    <h4 className="text-[14px] font-semibold truncate text-error">{video.filename}</h4>
                                                                    <span className="font-mono text-[12px] text-error font-bold">FAILED</span>
                                                                </div>
                                                                <p className="text-[12px] text-on-error-container mt-1">Processing error encountered</p>
                                                                <div className="flex gap-4 mt-2">
                                                                    <button className="text-[11px] text-on-surface-variant hover:text-on-surface transition-colors font-bold uppercase" onClick={() => router.push('/video/' + video.id)}>Details</button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            // Completed video file
                                            return (
                                                <div key={video.id} className="bg-surface-container/50 rounded-lg p-3 border border-outline-variant/5 cursor-pointer hover:bg-surface-variant/30 transition-colors" onClick={() => router.push('/video/' + video.id)}>
                                                    <div className="flex items-start gap-3">
                                                        <div className="w-12 h-12 rounded bg-surface-variant/30 flex items-center justify-center">
                                                            <span className="material-symbols-outlined text-tertiary-fixed-dim">check_circle</span>
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex justify-between items-start">
                                                                <h4 className="text-[14px] font-semibold truncate text-on-surface">{video.filename}</h4>
                                                                <span className="font-mono text-[12px] text-on-surface-variant">READY</span>
                                                            </div>
                                                            <div className="w-full h-1 bg-surface-variant/20 rounded-full mt-2">
                                                                <div className="h-full bg-tertiary-fixed-dim w-full opacity-50"></div>
                                                            </div>
                                                            <div className="flex justify-between items-center mt-2">
                                                                <p className="font-mono text-[10px] text-on-surface-variant/60 uppercase tracking-widest">{video.duration.toFixed(1)}s • {video.detections?.length || 0} TAGS</p>
                                                                {video.processing_time_sec > 0 && (
                                                                    <span className="font-mono text-[9px] text-on-surface-variant/50 uppercase tracking-widest">
                                                                        Processed in {formatTime(video.processing_time_sec * 1000)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </Layout>
    );
}
