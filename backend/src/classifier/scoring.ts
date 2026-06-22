import { EventDefinition } from "../schema/eventSchema";

export function normalizeLog(input: string): string {
  return input.toLowerCase().trim().replace(/\s+/g, " ");
}

export function confidenceFromKeywords(matchedKeywords: number, totalKeywords: number): number {
  if (totalKeywords === 0 || matchedKeywords === 0) {
    return 0;
  }
  return Math.min(0.5 + (matchedKeywords / totalKeywords) * 0.45, 0.9);
}

export function countKeywordMatches(normalizedLog: string, event: EventDefinition): number {
  const uniqueKeywords = new Set(event.keywords.map(normalizeLog).filter(Boolean));
  let matches = 0;

  for (const keyword of uniqueKeywords) {
    if (normalizedLog.includes(keyword)) {
      matches += 1;
    }
  }

  return matches;
}
