type Refetchable = { isError: boolean; refetch: () => unknown }

/** Retries only the queries that failed. Pull to refresh waits for every query
 * on the screen, so a hanging one would make its Try again do nothing. */
export function refetchFailed(queries: readonly Refetchable[]) {
  for (const query of queries) {
    if (query.isError) void query.refetch()
  }
}
