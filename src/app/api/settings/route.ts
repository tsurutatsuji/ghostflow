import { NextResponse } from "next/server";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

const SETTINGS_PATH = join(process.cwd(), "data", "settings.json");

function readSettings() {
  try {
    return JSON.parse(readFileSync(SETTINGS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

export async function GET() {
  return NextResponse.json(readSettings());
}

export async function PUT(req: Request) {
  const body = await req.json();
  const current = readSettings();
  const updated = { ...current, ...body };
  writeFileSync(SETTINGS_PATH, JSON.stringify(updated, null, 2), "utf-8");
  return NextResponse.json(updated);
}
