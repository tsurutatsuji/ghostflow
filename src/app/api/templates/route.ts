import { NextResponse } from "next/server";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import type { Template } from "@/types/template";

const TEMPLATES_DIR = join(process.cwd(), "data", "templates");

export async function GET() {
  const files = readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith(".json"));
  const templates: Template[] = files.map((f) =>
    JSON.parse(readFileSync(join(TEMPLATES_DIR, f), "utf-8"))
  );
  return NextResponse.json(templates);
}
