/** Newest-first by postedAt; undated items sink to the end (stable among themselves). */
export function sortByPostedAtDesc<T extends { postedAt?: Date }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aTime = a.postedAt?.getTime();
    const bTime = b.postedAt?.getTime();
    if (aTime === undefined && bTime === undefined) return 0;
    if (aTime === undefined) return 1;
    if (bTime === undefined) return -1;
    return bTime - aTime;
  });
}
