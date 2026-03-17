import { NextResponse } from "next/server";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Workflow } from "@/types/workflow";

const DATA_PATH = join(process.cwd(), "data", "workflows.json");

function readWorkflows(): Workflow[] {
  return JSON.parse(readFileSync(DATA_PATH, "utf-8"));
}

function writeWorkflows(workflows: Workflow[]) {
  writeFileSync(DATA_PATH, JSON.stringify(workflows, null, 2), "utf-8");
}

export async function GET() {
  return NextResponse.json(readWorkflows());
}

export async function POST(req: Request) {
  const body = await req.json();
  const workflows = readWorkflows();

  const newWorkflow: Workflow = {
    id: `wf-${Date.now()}`,
    name: body.name || "新規ワークフロー",
    description: body.description || "",
    nodes: body.nodes || [],
    enabled: true,
    createdAt: new Date().toISOString(),
  };

  workflows.push(newWorkflow);
  writeWorkflows(workflows);

  return NextResponse.json(newWorkflow, { status: 201 });
}

export async function PUT(req: Request) {
  const body = await req.json();
  const workflows = readWorkflows();
  const index = workflows.findIndex((w) => w.id === body.id);

  if (index === -1) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  workflows[index] = { ...workflows[index], ...body };
  writeWorkflows(workflows);

  return NextResponse.json(workflows[index]);
}

export async function DELETE(req: Request) {
  const { id } = await req.json();
  let workflows = readWorkflows();
  workflows = workflows.filter((w) => w.id !== id);
  writeWorkflows(workflows);
  return NextResponse.json({ ok: true });
}
