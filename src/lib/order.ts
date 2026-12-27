export function insertAt(ids: string[], id: string, index: number) {
  const next = ids.filter((x) => x !== id);
  if (!Number.isInteger(index) || index < 0 || index > next.length)
    throw new RangeError("Stale position");
  next.splice(index, 0, id);
  return next;
}
