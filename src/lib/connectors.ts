import "server-only";
import { authorizeUrl, connect, googleEnabled } from "./google";
import { connectZoom, zoomAuthorizeUrl, zoomEnabled } from "./zoom";

const ALL = {
  google: { enabled: googleEnabled, authorizeUrl, connect },
  zoom: { enabled: zoomEnabled, authorizeUrl: zoomAuthorizeUrl, connect: connectZoom },
};
export const connector = (name: string) => (Object.hasOwn(ALL, name) ? ALL[name as keyof typeof ALL] : null);
