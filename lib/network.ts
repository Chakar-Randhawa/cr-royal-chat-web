/**
 * Is the browser online? Treats "unknown" as online.
 *
 * Node 21+ defines a global `navigator` on the SERVER too, but it has no
 * `onLine`. Code that did `navigator.onLine` there got `undefined` (falsy),
 * so server-rendered pages believed the user was offline and printed the
 * "You're offline" banner into the HTML, which then failed to hydrate in a
 * browser that is online. Only an explicit `false` means offline.
 */
export function isNavigatorOnline(nav: { onLine?: unknown } | undefined | null): boolean {
  return nav?.onLine !== false;
}
