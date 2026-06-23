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
  return getMatchedKeywords(normalizedLog, event).length;
}

export function getMatchedKeywords(normalizedLog: string, event: EventDefinition): string[] {
  const uniqueKeywords = new Set(event.keywords.map(normalizeLog).filter(Boolean));
  const matches: string[] = [];

  for (const keyword of uniqueKeywords) {
    if (normalizedLog.includes(keyword)) {
      matches.push(keyword);
    }
  }

  return matches;
}

export function getMatchedPatterns(normalizedLog: string, event: EventDefinition): string[] {
  const matches: string[] = [];

  for (const pattern of event.patterns) {
    const normalizedPattern = normalizeLog(pattern);
    if (normalizedPattern && normalizedLog.includes(normalizedPattern)) {
      matches.push(pattern);
    }
  }

  return matches;
}
