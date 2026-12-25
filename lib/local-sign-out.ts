/**
 * Tells the session watcher that THIS tab is signing out on purpose.
 *
 * Supabase emits SIGNED_OUT while `auth.signOut()` is still resolving.
 * Without this flag the watcher would navigate to /login at that very
 * moment, unloading the page in the middle of the local cleanup
 * (clearing the outbox, purging cached private pages). The sign-out
 * flow navigates itself once the cleanup has finished.
 */
let localSignOutInProgress = false;

export function beginLocalSignOut(): void {
  localSignOutInProgress = true;
}

/** Call when a sign-out attempt failed so later remote sign-outs still redirect. */
export function endLocalSignOut(): void {
  localSignOutInProgress = false;
}

export function isLocalSignOutInProgress(): boolean {
  return localSignOutInProgress;
}
