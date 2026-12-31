// LinkedIn responses can contain comma-separated grants as well as spaces.
export function linkedInScopes(values: readonly string[]) {
  return [...new Set(values.flatMap(value=>value.split(/[,\s]+/)).filter(Boolean))];
}
