import { MODEL_IDS, MODEL_METADATA } from "./types.js";
import { analyzeWithZia } from "./ziaService.js";

export const MODEL_OPTIONS = [MODEL_METADATA[MODEL_IDS.ZIA]];

/**
 * Common analysis entry point using Zoho Catalyst Zia Text Analytics.
 */
export async function analyzeFeedbackWithModel(modelId, records, options = {}) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("At least one feedback record is required for analysis.");
  }

  const targetModel = modelId || MODEL_IDS.ZIA;
  if (targetModel !== MODEL_IDS.ZIA) {
    throw new Error(
      `Unsupported AI model "${targetModel}". Only "zia" (Zia Text Analytics) is enabled.`
    );
  }

  return analyzeWithZia(records, options);
}
