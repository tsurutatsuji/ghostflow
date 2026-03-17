/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Dashboard3DNode, Dashboard3DEdge, DashboardCategory } from "@/store/dashboard3d-store";

// d3-force-3d has no type declarations
const d3 = require("d3-force-3d") as {
  forceSimulation: any;
  forceManyBody: any;
  forceLink: any;
  forceCenter: any;
  forceCollide: any;
};

interface SimNode {
  id: string;
  x: number;
  y: number;
  z: number;
  type: Dashboard3DNode["type"];
  category?: DashboardCategory;
  fx?: number;
  fy?: number;
  fz?: number;
}

/** ノードIDから決定的な擬似乱数 (GHOST v2と同じ) */
function seededRandom(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  const x = Math.sin(hash) * 10000;
  return x - Math.floor(x);
}

/** フィボナッチ球面配置 (GHOST v2と同じ) */
function fibonacciSphere(index: number, total: number, radius: number) {
  const phi = Math.acos(1 - 2 * (index + 0.5) / total);
  const theta = Math.PI * (1 + Math.sqrt(5)) * index;
  return {
    x: radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.sin(phi) * Math.sin(theta),
    z: radius * Math.cos(phi),
  };
}

/** カテゴリグルーピングフォース (GHOST v2と同じ) */
function forceGroupByHierarchy(simNodes: SimNode[], strength: number = 0.2) {
  return () => {
    const catPositions = new Map<string, { x: number; y: number; z: number }>();
    for (const node of simNodes) {
      if (node.type === "category" && node.category) {
        catPositions.set(node.category, { x: node.x, y: node.y, z: node.z });
      }
    }
    for (const node of simNodes) {
      if (node.type === "core" || node.type === "category") continue;
      if (node.category) {
        const center = catPositions.get(node.category);
        if (center) {
          node.x += (center.x - node.x) * strength;
          node.y += (center.y - node.y) * strength;
          node.z += (center.z - node.z) * strength;
        }
      }
    }
  };
}

/** カテゴリ間反発フォース (GHOST v2と同じ) */
function forceCategorySeparation(simNodes: SimNode[], strength: number = 0.3) {
  return () => {
    for (let i = 0; i < simNodes.length; i++) {
      const a = simNodes[i];
      if (a.type === "core") continue;
      for (let j = i + 1; j < simNodes.length; j++) {
        const b = simNodes[j];
        if (b.type === "core") continue;
        if (a.category === b.category) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.1;
        if (dist < 10) {
          const force = strength * (1 - dist / 10) / dist;
          a.x += dx * force; a.y += dy * force; a.z += dz * force;
          b.x -= dx * force; b.y -= dy * force; b.z -= dz * force;
        }
      }
    }
  };
}

/**
 * d3-force-3d によるレイアウト計算 (GHOST v2のcompute3DLayoutをそのまま移植)
 */
export function computeDashboardLayout(
  nodes: Dashboard3DNode[],
  edges: Dashboard3DEdge[]
): Dashboard3DNode[] {
  if (nodes.length === 0) return [];

  const simNodes: SimNode[] = nodes.map((n) => ({
    id: n.id,
    x: n.x ?? (seededRandom(n.id + ":x") - 0.5) * 10,
    y: n.y ?? (seededRandom(n.id + ":y") - 0.5) * 10,
    z: n.z ?? (seededRandom(n.id + ":z") - 0.5) * 10,
    type: n.type,
    category: n.category,
  }));

  const simLinks = edges.map((e) => ({ source: e.source, target: e.target }));

  const n = simNodes.length;
  const chargeStrength = n > 20 ? -60 : n > 15 ? -50 : n > 10 ? -40 : -30;

  const simulation = d3.forceSimulation(simNodes, 3)
    .force(
      "link",
      d3.forceLink(simLinks)
        .id((d: SimNode) => d.id)
        .distance((link: { source: SimNode; target: SimNode }) => {
          if (link.source.type === "core" || link.target.type === "core") return 12;
          if (link.source.type === "category" || link.target.type === "category") return 7;
          return 4;
        })
        .strength(0.4)
    )
    .force("charge", d3.forceManyBody().strength(chargeStrength))
    .force("center", d3.forceCenter(0, 0, 0))
    .force("collide", d3.forceCollide(3))
    .stop();

  // コアを原点に固定
  for (const node of simNodes) {
    if (node.type === "core") {
      node.fx = 0; node.fy = 0; node.fz = 0;
      node.x = 0; node.y = 0; node.z = 0;
    }
  }

  // カテゴリをフィボナッチ球殻に初期配置
  const categoryNodes = simNodes.filter((n) => n.type === "category");
  const categoryShellRadius = n > 15 ? 16 : n > 10 ? 13 : 10;
  categoryNodes.forEach((catNode, i) => {
    const pos = fibonacciSphere(i, categoryNodes.length, categoryShellRadius);
    catNode.x = pos.x; catNode.y = pos.y; catNode.z = pos.z;
  });

  // カテゴリを球殻に維持
  simulation.force("categoryShell", () => {
    for (const node of simNodes) {
      if (node.type === "category") {
        const dist = Math.sqrt(node.x ** 2 + node.y ** 2 + node.z ** 2) || 1;
        const factor = 0.08 * (categoryShellRadius / dist - 1);
        node.x += node.x * factor;
        node.y += node.y * factor;
        node.z += node.z * factor;
      }
    }
  });

  simulation.force("hierarchyGroup", forceGroupByHierarchy(simNodes, 0.2));
  simulation.force("categorySeparation", forceCategorySeparation(simNodes, 0.4));

  // 300ティック回して安定
  for (let i = 0; i < 300; i++) {
    simulation.tick();
  }

  // オフセット補正+clamp
  const coreSimNode = simNodes.find((sn) => sn.type === "core");
  const offsetX = coreSimNode ? coreSimNode.x : 0;
  const offsetY = coreSimNode ? coreSimNode.y : 0;
  const offsetZ = coreSimNode ? coreSimNode.z : 0;
  const MAX_RANGE = n > 20 ? 30 : n > 15 ? 25 : n > 10 ? 20 : 15;
  const clamp = (v: number) => Math.max(-MAX_RANGE, Math.min(MAX_RANGE, v));

  return nodes.map((original) => {
    const sim = simNodes.find((s) => s.id === original.id);
    if (!sim) return original;
    return {
      ...original,
      x: clamp(sim.x - offsetX),
      y: clamp(sim.y - offsetY),
      z: clamp(sim.z - offsetZ),
    };
  });
}

/** WF名からカテゴリを自動推定 */
function inferCategory(name: string): DashboardCategory {
  const lower = name.toLowerCase();
  if (/x |post|tweet|reply|bip|engage|sns|social/i.test(lower)) return "marketing";
  if (/seo|blog|content|write|generat/i.test(lower)) return "content";
  if (/trend|compet|research|scan|analy|demand|valid/i.test(lower)) return "research";
  if (/build|deploy|mvp|dev|saas|app/i.test(lower)) return "development";
  return "analytics";
}

const CATEGORY_LABELS: Record<DashboardCategory, string> = {
  marketing: "Marketing",
  research: "Research",
  content: "Content",
  development: "Development",
  analytics: "Analytics",
};

/**
 * プロジェクト・WF・スキルから3Dノード/エッジを生成
 * コア → カテゴリ中継 → WF/PJ/Skill のピラミッド構造
 */
export function buildDashboardGraph(
  projects: Array<{ id: string; name: string; currentPhase?: string }>,
  workflows: Array<{ id: string; name: string; enabled?: boolean }>,
  recentRuns: Array<{ workflowId: string; status: string }>,
  skills?: Array<{ id: string; name: string }>
): { nodes: Dashboard3DNode[]; edges: Dashboard3DEdge[] } {
  const nodes: Dashboard3DNode[] = [];
  const edges: Dashboard3DEdge[] = [];

  nodes.push({ id: "ghostflow-core", label: "GhostFlow", type: "core", status: "idle" });

  // WFをカテゴリに分類
  const wfByCategory = new Map<DashboardCategory, Array<{ id: string; name: string; status: Dashboard3DNode["status"] }>>();
  workflows.forEach((wf) => {
    const cat = inferCategory(wf.name);
    const lastRun = recentRuns.find((r) => r.workflowId === wf.id);
    const status: Dashboard3DNode["status"] = lastRun ? (lastRun.status as Dashboard3DNode["status"]) : "idle";
    const arr = wfByCategory.get(cat) || [];
    arr.push({ id: wf.id, name: wf.name, status });
    wfByCategory.set(cat, arr);
  });

  if (projects.length > 0 && !wfByCategory.has("development")) {
    wfByCategory.set("development", []);
  }
  if (skills && skills.length > 0 && !wfByCategory.has("analytics")) {
    wfByCategory.set("analytics", []);
  }

  // カテゴリ中継ノード
  const usedCategories = Array.from(wfByCategory.keys());
  usedCategories.forEach((cat) => {
    const catNodeId = `cat-${cat}`;
    nodes.push({ id: catNodeId, label: CATEGORY_LABELS[cat], type: "category", status: "idle", category: cat });
    edges.push({ id: `e-core-${cat}`, source: "ghostflow-core", target: catNodeId });

    const wfs = wfByCategory.get(cat) || [];
    wfs.forEach((wf) => {
      nodes.push({ id: `wf-${wf.id}`, label: wf.name, type: "workflow", status: wf.status, category: cat });
      edges.push({ id: `e-${cat}-wf-${wf.id}`, source: catNodeId, target: `wf-${wf.id}` });
    });
  });

  const devCatId = "cat-development";
  projects.forEach((p) => {
    nodes.push({ id: `proj-${p.id}`, label: p.name, type: "project", status: "idle", category: "development" });
    const parentId = nodes.find((n) => n.id === devCatId) ? devCatId : "ghostflow-core";
    edges.push({ id: `e-dev-proj-${p.id}`, source: parentId, target: `proj-${p.id}` });
  });

  if (skills) {
    const analyticsCatId = "cat-analytics";
    skills.forEach((sk) => {
      nodes.push({ id: `skill-${sk.id}`, label: sk.name, type: "workflow", status: "success", category: "analytics" });
      const parentId = nodes.find((n) => n.id === analyticsCatId) ? analyticsCatId : "ghostflow-core";
      edges.push({ id: `e-analytics-skill-${sk.id}`, source: parentId, target: `skill-${sk.id}` });
    });
  }

  // データが完全に空の場合、デモ用ひな形
  if (workflows.length === 0 && projects.length === 0 && (!skills || skills.length === 0)) {
    const demoCategories: DashboardCategory[] = ["marketing", "research", "content", "development"];
    const demoWfs: Array<{ label: string; cat: DashboardCategory; status: Dashboard3DNode["status"] }> = [
      { label: "Trend Analysis", cat: "research", status: "success" },
      { label: "Competitor Scan", cat: "research", status: "idle" },
      { label: "Demand Scoring", cat: "research", status: "running" },
      { label: "X Auto Post", cat: "marketing", status: "running" },
      { label: "Reply Engagement", cat: "marketing", status: "success" },
      { label: "SEO Blog Writer", cat: "content", status: "success" },
      { label: "Newsletter Generator", cat: "content", status: "idle" },
      { label: "MVP Builder", cat: "development", status: "success" },
      { label: "Deploy & Monitor", cat: "development", status: "idle" },
      { label: "SaaS Idea Gen", cat: "development", status: "error" },
    ];

    demoCategories.forEach((cat) => {
      const catId = `cat-${cat}`;
      nodes.push({ id: catId, label: CATEGORY_LABELS[cat], type: "category", status: "idle", category: cat });
      edges.push({ id: `e-core-${cat}`, source: "ghostflow-core", target: catId });
    });

    demoWfs.forEach((wf, i) => {
      const wfId = `demo-wf-${i}`;
      nodes.push({ id: wfId, label: wf.label, type: "workflow", status: wf.status, category: wf.cat });
      edges.push({ id: `e-${wf.cat}-${wfId}`, source: `cat-${wf.cat}`, target: wfId });
    });
  }

  return { nodes, edges };
}
