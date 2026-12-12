export function matchesStatus(status: string, filter: string) {
  if (filter === 'Processing') return status === 'processing' || status === 'captured';
  return filter === 'All' || status === (filter === 'Failed' ? 'error' : filter.toLowerCase());
}
