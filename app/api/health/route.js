import { NextResponse } from "next/server";
import { getServerAuthConfigStatus } from "@/lib/ai/zohoAuth";
import { MODEL_OPTIONS } from "@/lib/ai";

export async function GET() {
  const config = getServerAuthConfigStatus();
  return NextResponse.json({
    ok: true,
    config,
    models: MODEL_OPTIONS,
  });
}
