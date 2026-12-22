/** What surrounds this page: a browser, or the Dualo app on the phone (which shows it in a WebView). */
type Host = { DUALO_APP?: boolean; DUALO_TABS?: boolean; ReactNativeWebView?: { postMessage: (s: string) => void } };
const host = (typeof window === "undefined" ? {} : window) as unknown as Host;

/** Inside the phone app: no "iPhone" pages then. */
export const IN_APP = host.DUALO_APP === true;
/** The app draws the tab bar itself (apps from before that do not say so, and get the page's own bar). */
export const NATIVE_TABS = host.DUALO_TABS === true;

/** Talks to the phone app around the WebView (does nothing in a browser). */
export function toApp(m: object): void {
  host.ReactNativeWebView?.postMessage(JSON.stringify(m));
}
