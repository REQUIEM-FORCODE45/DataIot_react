const LAST_SHARED_PATH_KEY = "dataiot:last-shared-path";

export const readShareJwt = (token?: string | null): string | null => {
  if (!token) return null;
  try {
    return sessionStorage.getItem(`dataiot:share-jwt:${token}`);
  } catch {
    return null;
  }
};

export const writeShareJwt = (token: string | null | undefined, jwt: string | null): void => {
  if (!token) return;
  try {
    const key = `dataiot:share-jwt:${token}`;
    if (jwt) sessionStorage.setItem(key, jwt);
    else sessionStorage.removeItem(key);
  } catch {
    /* ignore storage restrictions in WebView/incognito */
  }
};

export const saveLastSharedPath = (token?: string | null): void => {
  if (!token) return;
  try {
    localStorage.setItem(LAST_SHARED_PATH_KEY, `/s/${token}`);
  } catch {
    /* ignore */
  }
};

export const readLastSharedPath = (): string | null => {
  try {
    const raw = localStorage.getItem(LAST_SHARED_PATH_KEY);
    if (raw && raw.startsWith("/s/") && raw.length > 4) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
};

export const clearLastSharedPath = (): void => {
  try {
    localStorage.removeItem(LAST_SHARED_PATH_KEY);
  } catch {
    /* ignore */
  }
};

export const isStandaloneMode = (): boolean => {
  if (typeof window === "undefined") return false;
  const mediaStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
  const iosStandalone = (window.navigator as { standalone?: boolean }).standalone === true;
  return mediaStandalone || iosStandalone;
};

export const isIosMobileSafari = (): boolean => {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isWebkit = /WebKit/i.test(ua);
  const isCriOS = /CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isWebkit && !isCriOS;
};
