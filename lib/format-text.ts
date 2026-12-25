/** Wraps the selection in a Markdown marker and keeps the inner text selected. */
export function wrapSelection(value: string, start: number, end: number, marker: string) {
  return {
    value: value.slice(0, start) + marker + value.slice(start, end) + marker + value.slice(end),
    start: start + marker.length,
    end: end + marker.length,
  };
}
