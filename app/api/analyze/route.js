import { NextResponse } from "next/server";
import { analyzeFeedbackWithModel } from "@/lib/ai";
import { extractFeedbackRecords, parseCsvText } from "@/lib/csv/parser";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const body = await request.json();
    const modelId = body?.modelId || "zia";

    let records = body?.records;

    // Also support passing raw csvText + mapping directly to the shared pipeline
    if (!Array.isArray(records) && typeof body?.csvText === "string") {
      const parsed = parseCsvText(body.csvText);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      const extracted = extractFeedbackRecords(parsed.rows, body.mapping);
      if (!extracted.ok) {
        return NextResponse.json({ error: extracted.error }, { status: 400 });
      }
      records = extracted.records;
    }

    if (!Array.isArray(records) || records.length === 0) {
      return NextResponse.json(
        { error: "No valid feedback records were provided for analysis." },
        { status: 400 }
      );
    }

    // Sanitize records into the canonical shape before passing to Zia Text Analytics
    const sanitizedRecords = records
      .map((rec, index) => ({
        id: String(rec?.id || `fb-${index + 1}`),
        rowNumber: Number(rec?.rowNumber) || index + 1,
        text: String(rec?.text || "").trim(),
        product: rec?.product ? String(rec.product).trim() : null,
        rating: rec?.rating ? String(rec.rating).trim() : null,
        date: rec?.date ? String(rec.date).trim() : null,
      }))
      .filter((rec) => rec.text.length > 0);

    if (sanitizedRecords.length === 0) {
      return NextResponse.json(
        { error: "All provided feedback records were empty." },
        { status: 400 }
      );
    }

    const result = await analyzeFeedbackWithModel(modelId, sanitizedRecords);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error?.message || "Unexpected error during analysis.";
    console.error("[/api/analyze] Error:", message);
    const isConfigError =
      message.includes("not configured") ||
      message.includes("Unsupported AI model");
    return NextResponse.json(
      { error: message },
      { status: isConfigError ? 400 : 502 }
    );
  }
}
