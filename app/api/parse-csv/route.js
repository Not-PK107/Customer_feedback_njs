import { NextResponse } from "next/server";
import { parseCsvText, validateCsvFile } from "@/lib/csv/parser";

export async function POST(request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let csvText = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const fileCheck = validateCsvFile(file);
      if (!fileCheck.valid) {
        return NextResponse.json({ error: fileCheck.error }, { status: 400 });
      }
      csvText = await file.text();
    } else {
      const body = await request.json();
      csvText = body?.csvText || "";
    }

    const parsed = parseCsvText(csvText);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      headers: parsed.headers,
      totalRows: parsed.rows.length,
      emptyRowsSkipped: parsed.emptyRowsSkipped,
      warnings: parsed.warnings,
      suggestedMapping: parsed.suggestedMapping,
      previewRows: parsed.rows.slice(0, 10),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || "Failed to parse CSV payload." },
      { status: 400 }
    );
  }
}
