import "server-only";
import { authorizeUrl, connect, googleEnabled } from "./google";
import { connectZoom, zoomAuthorizeUrl, zoomEnabled } from "./zoom";

const ALL = {
  google: { enabled: googleEnabled, authorizeUrl, connect },
  zoom: { enabled: zoomEnabled, authorizeUrl: zoomAuthorizeUrl, connect: connectZoom },
};
/** The connection by name, or null when it doesn't exist or this account isn't offered it. */
export const connector = (name: string, zoom: boolean) => (Object.hasOwn(ALL, name) && (name !== "zoom" || zoom) ? ALL[name as keyof typeof ALL] : null);
