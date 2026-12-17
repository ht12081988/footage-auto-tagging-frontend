"use client";

import { useEffect, useState } from "react";
import Layout from "@/components/Layout";
import { API_BASE_URL } from "@/config";

interface Condition {
    metric: string;
    operator: ">" | "<" | ">=" | "<=" | "==";
    value: number;
}

interface CustomRule {
    id: string;
    name: string;
    description: string;
    logical_operator: "AND" | "OR";
    conditions_json: Condition[];
    is_enabled: boolean;
}

const AVAILABLE_METRICS = [
    { key: "BODY_ORIENTATION_ANGLE", label: "Body Orientation Angle (0°-90°)" },
    { key: "TORSO_ANGLE_VERT", label: "Torso Angle (Vertical) (0°-90°)" },
    { key: "KNEE_ANGLE", label: "Knee Angle (0°-180°)" },
    { key: "ELBOW_ANGLE", label: "Elbow Angle (0°-180°)" },
    { key: "STANCE_WIDTH_RATIO", label: "Stance Width Ratio (0.5-2.5)" },
    { key: "HEAD_FORWARD_LEAN", label: "Head Forward Lean (0.0-0.5)" },
    { key: "GAZE_ALIGNMENT", label: "Gaze Alignment (-90°-90°)" },
    { key: "IS_SITTING", label: "Sitting Status (0.0 or 1.0)" },
    { key: "IS_MOVING_FAST", label: "Moving Fast Horizontally (0.0 or 1.0)" },
    { key: "WRIST_VELOCITY", label: "Wrist Velocity (max per-frame change)" },
    { key: "ANKLE_VELOCITY", label: "Ankle Velocity (average change)" },
    { key: "HIP_DROP_SPEED", label: "Hip Drop Speed (downward velocity)" },
    { key: "WRIST_TO_FACE_DIST_RATIO", label: "Wrist-to-Face Distance (height-relative)" },
    { key: "WRIST_TO_EAR_DIST_RATIO", label: "Wrist-to-Ear Distance (height-relative)" },
    { key: "WRISTS_MIDLINE_CROSS", label: "Wrists Midline Cross (0.0 or 1.0)" },
    { key: "WRISTS_CONVERGENCE_RATE", label: "Wrists Convergence Rate (prev/curr dist)" },
    { key: "ANKLES_ABOVE_HIP", label: "Ankles Above Hip (0.0 or 1.0)" },
    { key: "FISTS_RAISED", label: "Fists/Wrists Raised Above Shoulder (0.0 or 1.0)" },
    { key: "HAND_WAVE_REVERSALS", label: "Hand Waving Reversals Count" }
];

export default function RulesEnginePage() {
    const [rules, setRules] = useState<CustomRule[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    // Modal & Form state
    const [showModal, setShowModal] = useState(false);
    const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
    const [newRuleName, setNewRuleName] = useState("");
    const [newRuleDesc, setNewRuleDesc] = useState("");
    const [newRuleLogical, setNewRuleLogical] = useState<"AND" | "OR">("AND");
    const [newRuleConditions, setNewRuleConditions] = useState<Condition[]>([
        { metric: "BODY_ORIENTATION_ANGLE", operator: ">", value: 70 }
    ]);
    const [newRuleEnabled, setNewRuleEnabled] = useState(true);

    const loadRules = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/rules`);
            if (res.ok) {
                const data = await res.json();
                setRules(data);
            } else {
                throw new Error("Failed to retrieve custom rules.");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadRules();
    }, []);

    const handleOpenNewModal = () => {
        setEditingRuleId(null);
        setNewRuleName("");
        setNewRuleDesc("");
        setNewRuleLogical("AND");
        setNewRuleConditions([{ metric: "BODY_ORIENTATION_ANGLE", operator: ">", value: 70 }]);
        setNewRuleEnabled(true);
        setShowModal(true);
    };

    const handleEditRule = (rule: CustomRule) => {
        setEditingRuleId(rule.id);
        setNewRuleName(rule.name);
        setNewRuleDesc(rule.description || "");
        setNewRuleLogical(rule.logical_operator);
        setNewRuleConditions(rule.conditions_json);
        setNewRuleEnabled(rule.is_enabled);
        setShowModal(true);
    };

    const handleAddCondition = () => {
        setNewRuleConditions([...newRuleConditions, { metric: "BODY_ORIENTATION_ANGLE", operator: ">", value: 70 }]);
    };

    const handleRemoveCondition = (index: number) => {
        if (newRuleConditions.length > 1) {
            setNewRuleConditions(newRuleConditions.filter((_, i) => i !== index));
        }
    };

    const handleConditionChange = (index: number, field: keyof Condition, val: any) => {
        const updated = [...newRuleConditions];
        updated[index] = { ...updated[index], [field]: val };
        setNewRuleConditions(updated);
    };

    const handleToggleRule = async (rule: CustomRule) => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/rules/${rule.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: rule.name,
                    description: rule.description,
                    logical_operator: rule.logical_operator,
                    conditions_json: rule.conditions_json,
                    is_enabled: !rule.is_enabled
                })
            });
            if (res.ok) {
                loadRules();
            } else {
                throw new Error("Failed to update rule status.");
            }
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleSaveRule = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newRuleName.trim()) return;

        try {
            const url = editingRuleId 
                ? `${API_BASE_URL}/api/rules/${editingRuleId}`
                : `${API_BASE_URL}/api/rules`;
            
            const method = editingRuleId ? "PUT" : "POST";

            const res = await fetch(url, {
                method: method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: newRuleName,
                    description: newRuleDesc,
                    logical_operator: newRuleLogical,
                    conditions_json: newRuleConditions,
                    is_enabled: newRuleEnabled
                })
            });

            if (res.ok) {
                setSuccessMessage(
                    editingRuleId 
                        ? `Rule "${newRuleName}" updated successfully!`
                        : `Rule "${newRuleName}" created successfully!`
                );
                setNewRuleName("");
                setNewRuleDesc("");
                setNewRuleLogical("AND");
                setNewRuleConditions([{ metric: "BODY_ORIENTATION_ANGLE", operator: ">", value: 70 }]);
                setNewRuleEnabled(true);
                setEditingRuleId(null);
                setShowModal(false);
                loadRules();
                setTimeout(() => setSuccessMessage(""), 4000);
            } else {
                throw new Error("Failed to save rule.");
            }
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleDeleteRule = async (id: string) => {
        if (!confirm("Are you sure you want to delete this custom action rule?")) return;
        try {
            const res = await fetch(`${API_BASE_URL}/api/rules/${id}`, {
                method: "DELETE"
            });
            if (res.ok) {
                setSuccessMessage("Rule deleted successfully.");
                loadRules();
                setTimeout(() => setSuccessMessage(""), 4000);
            } else {
                throw new Error("Failed to delete rule.");
            }
        } catch (err: any) {
            setError(err.message);
        }
    };

    return (
        <Layout activePage="rules">
            <div className="px-6 md:px-margin-desktop max-w-7xl mx-auto space-y-6">
                
                {/* Header */}
                <header className="glass-panel p-6 rounded-2xl border border-outline-variant/30 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface-container/30">
                    <div>
                        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                            <span className="material-symbols-outlined text-primary text-[28px]">rule</span>
                            Rules Engine
                        </h1>
                        <p className="text-xs text-on-surface-variant mt-1.5 max-w-2xl">
                            Compose rules combining multi-joint metrics to trigger automated security alarms on CCTV live streams and offline video analytics.
                        </p>
                    </div>
                    <button 
                        onClick={handleOpenNewModal}
                        className="px-5 py-2.5 bg-gradient-to-r from-primary to-[#60d6ff] text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all hover:shadow-[0_0_20px_rgba(164,230,255,0.4)] hover:scale-[1.02]"
                    >
                        <span className="material-symbols-outlined text-[16px] font-bold">add</span>
                        New Custom Rule
                    </button>
                </header>

                {successMessage && (
                    <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-xl flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                        <span>{successMessage}</span>
                    </div>
                )}

                {error && (
                    <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px]">error</span>
                        <span>{error}</span>
                    </div>
                )}

                {loading ? (
                    <div className="text-center py-20 flex flex-col items-center gap-4">
                        <span className="material-symbols-outlined text-[36px] text-primary animate-spin">progress_activity</span>
                        <p className="text-xs text-on-surface-variant font-medium">Retrieving active rules...</p>
                    </div>
                ) : rules.length === 0 ? (
                    <div className="glass-panel text-center py-20 flex flex-col items-center gap-4 border border-outline-variant/20 rounded-2xl bg-surface-container/20">
                        <span className="material-symbols-outlined text-[48px] text-on-surface-variant/30">rule_folder</span>
                        <div>
                            <h3 className="text-base font-bold text-white">No Custom Rules Configured</h3>
                            <p className="text-xs text-on-surface-variant mt-1 max-w-xs mx-auto">Create rules combining joint angle metrics to detect custom activities.</p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {rules.map((rule) => (
                            <div key={rule.id} className="glass-panel p-5 rounded-2xl border border-outline-variant/30 hover:border-primary/50 hover:shadow-[0_4px_20px_rgba(3,169,244,0.1)] transition-all duration-300 flex flex-col justify-between bg-surface-container/20 backdrop-blur-md">
                                <div className="space-y-3">
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="min-w-0 flex-1">
                                            <h3 className="text-base font-bold text-white leading-tight truncate">{rule.name}</h3>
                                            <span className="text-[10px] text-on-surface-variant leading-relaxed block mt-1 line-clamp-2">{rule.description || "No description provided."}</span>
                                        </div>
                                        <div className="flex gap-1 shrink-0">
                                            <button 
                                                onClick={() => handleEditRule(rule)}
                                                className="text-on-surface-variant hover:text-primary p-1.5 rounded-lg hover:bg-primary/10 transition-all flex items-center justify-center"
                                                title="Edit rule"
                                            >
                                                <span className="material-symbols-outlined text-[16px]">edit</span>
                                            </button>
                                            <button 
                                                onClick={() => handleDeleteRule(rule.id)}
                                                className="text-on-surface-variant hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10 transition-all flex items-center justify-center"
                                                title="Delete rule"
                                            >
                                                <span className="material-symbols-outlined text-[16px]">delete</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Conditions list */}
                                    <div className="space-y-1.5 pt-3 border-t border-outline-variant/10">
                                        <div className="flex justify-between items-center mb-2">
                                            <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Evaluation Logic:</span>
                                            <span className="px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded font-mono text-[9px] font-bold">{rule.logical_operator}</span>
                                        </div>
                                        {rule.conditions_json.map((c, idx) => (
                                            <div key={idx} className="flex items-center gap-1.5 p-2 bg-black/40 rounded-lg border border-outline-variant/5 text-[11px] font-mono">
                                                <span className="text-white/80 font-bold truncate max-w-[130px]">{c.metric}</span>
                                                <span className="text-primary font-bold">{c.operator}</span>
                                                <span className="text-white font-bold">{c.value}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-4 pt-3 border-t border-outline-variant/10 flex justify-between items-center text-[10px] text-on-surface-variant">
                                    <span className={`flex items-center gap-1 font-semibold ${rule.is_enabled ? "text-emerald-400" : "text-on-surface-variant/40"}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${rule.is_enabled ? "bg-emerald-400 animate-pulse" : "bg-on-surface-variant/30"}`}></span>
                                        {rule.is_enabled ? "Rule Active" : "Disabled"}
                                    </span>
                                    {/* Toggle Switch */}
                                    <button 
                                        onClick={() => handleToggleRule(rule)}
                                        className={`w-9 h-5 rounded-full p-0.5 transition-all duration-300 ${rule.is_enabled ? "bg-primary" : "bg-surface-variant/50 border border-outline-variant/20"}`}
                                        title={rule.is_enabled ? "Deactivate Rule" : "Activate Rule"}
                                    >
                                        <div className={`w-4 h-4 rounded-full bg-slate-950 transition-all duration-300 ${rule.is_enabled ? "translate-x-4" : "translate-x-0 bg-white"}`}></div>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Add/Edit Rule Modal */}
                {showModal && (
                    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
                        <div className="bg-surface-container/95 border border-outline-variant/30 rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto custom-scrollbar flex flex-col p-6 space-y-4 backdrop-blur-xl">
                            
                            <div className="flex justify-between items-center border-b border-outline-variant/10 pb-3">
                                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                    <span className="material-symbols-outlined text-primary">{editingRuleId ? 'edit_note' : 'playlist_add'}</span>
                                    {editingRuleId ? 'Edit Custom Action Rule' : 'Create Custom Action Rule'}
                                </h2>
                                <button 
                                    onClick={() => setShowModal(false)}
                                    className="text-on-surface-variant hover:text-white p-1 hover:bg-surface-variant/30 rounded-lg transition-colors"
                                >
                                    <span className="material-symbols-outlined">close</span>
                                </button>
                            </div>

                            <form onSubmit={handleSaveRule} className="space-y-4">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">Rule Name</label>
                                    <input 
                                        type="text" 
                                        required 
                                        value={newRuleName} 
                                        onChange={e => setNewRuleName(e.target.value)} 
                                        placeholder="e.g. Crouch Alert" 
                                        className="w-full bg-surface-container-lowest/80 border border-outline-variant/30 focus:border-primary focus:ring-1 focus:ring-primary/30 rounded-xl px-4 py-2.5 text-xs text-white outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">Description</label>
                                    <textarea 
                                        value={newRuleDesc} 
                                        onChange={e => setNewRuleDesc(e.target.value)} 
                                        placeholder="Brief details of what this rule is designed to monitor." 
                                        rows={2}
                                        className="w-full bg-surface-container-lowest/80 border border-outline-variant/30 focus:border-primary focus:ring-1 focus:ring-primary/30 rounded-xl px-4 py-2 text-xs text-white outline-none transition-all resize-none"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center">
                                        <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Logic Operator</label>
                                        <div className="flex gap-2">
                                            <button 
                                                type="button" 
                                                onClick={() => setNewRuleLogical("AND")}
                                                className={`px-3 py-1 text-[10px] font-bold uppercase rounded-lg border transition-all ${newRuleLogical === "AND" ? "bg-primary border-primary text-slate-950" : "bg-transparent border-outline-variant/30 text-on-surface-variant hover:text-white"}`}
                                            >
                                                AND (All Match)
                                            </button>
                                            <button 
                                                type="button" 
                                                onClick={() => setNewRuleLogical("OR")}
                                                className={`px-3 py-1 text-[10px] font-bold uppercase rounded-lg border transition-all ${newRuleLogical === "OR" ? "bg-primary border-primary text-slate-950" : "bg-transparent border-outline-variant/30 text-on-surface-variant hover:text-white"}`}
                                            >
                                                OR (Any Match)
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-3 pt-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Conditions List</label>
                                        <button 
                                            type="button" 
                                            onClick={handleAddCondition}
                                            className="text-[10px] font-bold text-primary hover:text-white flex items-center gap-1 transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">add</span>
                                            Add Condition
                                        </button>
                                    </div>

                                    <div className="space-y-3 max-h-[30vh] overflow-y-auto custom-scrollbar pr-1">
                                        {newRuleConditions.map((cond, idx) => (
                                            <div key={idx} className="flex flex-col sm:flex-row items-center gap-2 p-3 bg-surface-container-lowest/80 border border-outline-variant/20 rounded-xl relative group">
                                                <select 
                                                    value={cond.metric} 
                                                    onChange={e => handleConditionChange(idx, "metric", e.target.value)}
                                                    className="flex-1 bg-surface-container border border-outline-variant/30 focus:border-primary text-xs text-white rounded-lg p-2 outline-none w-full cursor-pointer"
                                                >
                                                    {AVAILABLE_METRICS.map(m => (
                                                        <option key={m.key} value={m.key}>{m.label}</option>
                                                    ))}
                                                </select>

                                                <select 
                                                    value={cond.operator} 
                                                    onChange={e => handleConditionChange(idx, "operator", e.target.value)}
                                                    className="bg-surface-container border border-outline-variant/30 focus:border-primary text-xs text-white rounded-lg p-2 outline-none w-full sm:w-20 cursor-pointer"
                                                >
                                                    <option value=">">&gt;</option>
                                                    <option value="<">&lt;</option>
                                                    <option value=">=">&gt;=</option>
                                                    <option value="<=">&lt;=</option>
                                                    <option value="==">==</option>
                                                </select>

                                                <div className="flex items-center gap-2 w-full sm:w-24">
                                                    <input 
                                                        type="number" 
                                                        value={cond.value} 
                                                        onChange={e => handleConditionChange(idx, "value", parseFloat(e.target.value) || 0)}
                                                        className="w-full bg-surface-container border border-outline-variant/30 focus:border-primary text-xs text-white rounded-lg p-2 outline-none text-center"
                                                    />
                                                </div>

                                                {newRuleConditions.length > 1 && (
                                                    <button 
                                                        type="button" 
                                                        onClick={() => handleRemoveCondition(idx)}
                                                        className="text-on-surface-variant hover:text-red-400 p-1.5 rounded-lg flex items-center justify-center shrink-0 hover:bg-red-500/10 transition-colors"
                                                        title="Remove condition"
                                                    >
                                                        <span className="material-symbols-outlined text-[16px]">close</span>
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex justify-between items-center pt-2 pb-2">
                                    <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Rule Enabled</label>
                                    <button 
                                        type="button"
                                        onClick={() => setNewRuleEnabled(!newRuleEnabled)}
                                        className={`w-9 h-5 rounded-full p-0.5 transition-all duration-300 ${newRuleEnabled ? "bg-primary" : "bg-surface-variant/50 border border-outline-variant/20"}`}
                                        title={newRuleEnabled ? "Deactivate on save" : "Activate on save"}
                                    >
                                        <div className={`w-4 h-4 rounded-full bg-slate-950 transition-all duration-300 ${newRuleEnabled ? "translate-x-4" : "translate-x-0 bg-white"}`}></div>
                                    </button>
                                </div>

                                <div className="flex justify-end gap-3 pt-4 border-t border-outline-variant/10">
                                    <button 
                                        type="button" 
                                        onClick={() => setShowModal(false)}
                                        className="px-4 py-2 border border-outline-variant/30 text-on-surface-variant hover:text-white rounded-xl text-xs transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        type="submit"
                                        className="px-5 py-2 bg-gradient-to-r from-primary to-[#60d6ff] text-slate-950 font-bold rounded-xl text-xs transition-all hover:shadow-[0_0_20px_rgba(164,230,255,0.4)]"
                                    >
                                        {editingRuleId ? 'Update Rule' : 'Save Rule'}
                                    </button>
                                </div>
                            </form>

                        </div>
                    </div>
                )}

            </div>
        </Layout>
    );
}
