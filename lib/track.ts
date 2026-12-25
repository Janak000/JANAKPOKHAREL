type EventParams = Record<string, string>;

/**
 * Sends a GA4 event through the Google tag that GTM loads.
 *
 * `send_to` is required: the tag is loaded by GTM, not by a gtag('config')
 * call on the page, so an event without it stays in the dataLayer and never
 * reaches GA4. The ID comes from the CMS setting, put on <html> by the layout.
 * Events fired before GTM has loaded wait in the dataLayer.
 */
export function trackEvent(name: string, params: EventParams = {}) {
  const gaId = document.documentElement.dataset.gaId;
  if (!gaId) return;
  const w = window as unknown as { dataLayer?: unknown[] };
  const dataLayer = (w.dataLayer = w.dataLayer || []);
  // gtag() must push the `arguments` object itself; a plain array is ignored.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  }
  gtag("event", name, { ...params, send_to: gaId });
}
