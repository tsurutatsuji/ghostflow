import { NextResponse } from "next/server";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Workflow } from "@/types/workflow";

const DATA_PATH = join(process.cwd(), "data", "workflows.json");

export async function POST(req: Request) {
  const body = await req.json();

  if (!body.name || !Array.isArray(body.nodes)) {
    return NextResponse.json(
      { error: "Invalid workflow format: name and nodes are required" },
      { status: 400 }
    );
  }

  const workflows: Workflow[] = JSON.parse(readFileSync(DATA_PATH, "utf-8"));

  const newWorkflow: Workflow = {
    id: `wf-${Date.now()}`,
    name: body.name,
    description: body.description || "",
    nodes: body.nodes,
    edges: body.edges,
    enabled: true,
    createdAt: new Date().toISOString(),
    cron: body.cron,
  };

  workflows.push(newWorkflow);
  writeFileSync(DATA_PATH, JSON.stringify(workflows, null, 2), "utf-8");

  return NextResponse.json(newWorkflow, { status: 201 });
}
