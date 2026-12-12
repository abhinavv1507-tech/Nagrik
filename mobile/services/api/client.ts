import * as SecureStore from "expo-secure-store";

export const API_URL = process.env.EXPO_PUBLIC_API_URL || "";
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); this.name = "ApiError"; } }
let onUnauthorized: (() => void) | undefined;
export function setUnauthorizedHandler(handler: () => void) { onUnauthorized = handler; }
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_URL) throw new Error("Set EXPO_PUBLIC_API_URL in mobile/.env to your FastAPI server address.");
  const token = await SecureStore.getItemAsync("nagrik.access-token");
  const response = await fetch(`${API_URL}${path}`, { ...init, headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  if (response.status === 401) { await SecureStore.deleteItemAsync("nagrik.access-token"); onUnauthorized?.(); }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(body?.detail || body?.message || `Request failed (${response.status})`, response.status);
  return body as T;
}
