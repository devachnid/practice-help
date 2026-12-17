/** A requirement, decision or open-question ID from the app's requirements, such as LV-04a, D-44 or Q-01. */
export const REQUIREMENT_ID = /^[A-Z]+-\d+[a-z]?$/;

/**
 * The sources a page's footer lists. Reviewers see them all. Staff see no file paths or links (they are
 * admin jargon); a rules page keeps its requirement IDs, as the spec asks.
 */
export function sourcesShown(sources: string[], { kind, reviewer }: { kind?: string; reviewer: boolean }): string[] {
  if (reviewer) return sources;
  return kind === 'rule' ? sources.filter((s) => REQUIREMENT_ID.test(s)) : [];
}
