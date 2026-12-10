export const baseCaseColumnIds = [
  "client", "latestAnnotation", "nationalId", "phone", "relativePhone", "email", "relativeName", "relativeRelationship",
  "counterparty", "type", "owners", "status", "filings", "clientCity", "filingCity", "alert", "dueDate", "fees", "paid",
] as const;

export function resolveCaseColumnOrder(savedOrder: string[], customIds: string[]) {
  const known = [...baseCaseColumnIds, ...customIds];
  const knownIds = new Set<string>(known);
  const ordered = savedOrder.filter((id) => knownIds.has(id));
  if (!ordered.includes("latestAnnotation") && ordered.includes("client")) {
    ordered.splice(ordered.indexOf("client") + 1, 0, "latestAnnotation");
  }
  return [...new Set([...ordered, ...known])];
}

export function moveCaseColumn(order: string[], sourceId: string, targetId: string) {
  if (sourceId === targetId || !order.includes(sourceId) || !order.includes(targetId)) return order;
  const targetIndex = order.indexOf(targetId);
  const moved = order.filter((id) => id !== sourceId);
  moved.splice(targetIndex, 0, sourceId);
  return moved;
}
