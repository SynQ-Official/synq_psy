/** Builds `?a=1&b=2` from a filter object, skipping `undefined`, `null` and empty strings. */
export function queryString(filters: object = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  });
  const result = params.toString();
  return result ? `?${result}` : "";
}
