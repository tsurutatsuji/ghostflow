import type { WorkflowNode } from "./workflow";

export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  nodes: WorkflowNode[];
}
