/** Keep the first page stable while the operator is reviewing other pages
 * or confirming a handoff. A manual refresh starts a fresh view.
 */
export function inboxAutoRefreshPaused(hasExtraPages: boolean, loadingPage: boolean, confirmingDelivery: boolean) {
  return hasExtraPages || loadingPage || confirmingDelivery
}
