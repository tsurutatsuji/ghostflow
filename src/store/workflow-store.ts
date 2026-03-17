import { create } from "zustand";
import type { Workflow, HistoryEntry } from "@/types/workflow";

interface WorkflowState {
  workflows: Workflow[];
  history: HistoryEntry[];
  loading: boolean;

  fetchWorkflows: () => Promise<void>;
  fetchHistory: (workflowId: string) => Promise<void>;
  updateWorkflow: (workflow: Workflow) => Promise<void>;
  runWorkflow: (
    workflowId: string,
    onNodeUpdate: (nodeId: string, status: string, result?: string) => void
  ) => Promise<void>;
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  workflows: [],
  history: [],
  loading: false,

  fetchWorkflows: async () => {
    set({ loading: true });
    try {
      const res = await fetch("/api/workflows");
      const data = await res.json();
      set({ workflows: data });
    } finally {
      set({ loading: false });
    }
  },

  updateWorkflow: async (workflow: Workflow) => {
    await fetch("/api/workflows", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(workflow),
    });
    // ローカル状態も即更新
    set((state) => ({
      workflows: state.workflows.map((w) =>
        w.id === workflow.id ? workflow : w
      ),
    }));
  },

  fetchHistory: async (workflowId: string) => {
    const res = await fetch(`/api/workflows/${workflowId}/history`);
    const data = await res.json();
    set({ history: data });
  },

  runWorkflow: async (workflowId, onNodeUpdate) => {
    // 即座に「実行中」を反映
    set((state) => ({
      workflows: state.workflows.map((w) =>
        w.id === workflowId ? { ...w, lastStatus: "running" as const } : w
      ),
    }));

    const res = await fetch(`/api/workflows/${workflowId}/run`, {
      method: "POST",
    });

    if (!res.body) throw new Error("No response body");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "node-start") {
              onNodeUpdate(data.nodeId, "running");
            } else if (data.type === "node-done") {
              onNodeUpdate(data.nodeId, "done", data.result);
            } else if (data.type === "node-error") {
              onNodeUpdate(data.nodeId, "error", data.error);
            } else if (data.type === "workflow-done") {
              // 完了後にworkflows一覧を再取得して最終実行時刻を更新
              get().fetchWorkflows();
              get().fetchHistory(workflowId);
            }
          } catch {
            // parse error
          }
        }
      }
    }
  },
}));
