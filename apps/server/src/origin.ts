const PRIVATE_HOST = /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

/** True for an origin in the list, or (with devOrigins) a plain http origin on localhost or a private LAN address. */
export function isAllowedOrigin(origin: string, allowed: string, devOrigins: boolean): boolean {
  const list = allowed.split(",").map((s) => s.trim()).filter(Boolean);
  if (list.includes(origin)) return true;
  if (!devOrigins) return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  return url.protocol === "http:" && url.origin === origin && PRIVATE_HOST.test(url.hostname);
}
