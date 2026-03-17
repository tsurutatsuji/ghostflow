import { create } from "zustand";

export type ViewMode3D = "3d" | "hybrid" | "2d";

export type DashboardCategory = "marketing" | "research" | "content" | "development" | "analytics";

export interface Dashboard3DNode {
  id: string;
  label: string;
  type: "core" | "category" | "project" | "workflow";
  status: "idle" | "running" | "success" | "error";
  category?: DashboardCategory;
  /** WF only — parent project id */
  projectId?: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface Dashboard3DEdge {
  id: string;
  source: string;
  target: string;
}

interface Dashboard3DStore {
  viewMode: ViewMode3D;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  heartbeatActive: boolean;

  setViewMode: (mode: ViewMode3D) => void;
  setSelectedNode: (id: string | null) => void;
  setHoveredNode: (id: string | null) => void;
  triggerHeartbeat: () => void;
}

export const useDashboard3DStore = create<Dashboard3DStore>()((set) => ({
  viewMode: "2d",
  selectedNodeId: null,
  hoveredNodeId: null,
  heartbeatActive: false,

  setViewMode: (mode) => set({ viewMode: mode }),
  setSelectedNode: (id) => set({ selectedNodeId: id }),
  setHoveredNode: (id) => set({ hoveredNodeId: id }),

  triggerHeartbeat: () => {
    set({ heartbeatActive: true });
    setTimeout(() => set({ heartbeatActive: false }), 2000);
  },
}));
