/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from "./firebase";

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Server will reject if unauthenticated
  }
  return headers;
}

export async function generateScriptSuggestion(
  propertyName: string,
  category: string,
  strategy: string
): Promise<string> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch("/api/ai/script-suggestion", {
      method: "POST",
      headers,
      body: JSON.stringify({ propertyName, category, strategy }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return payload?.error || "Error al conectar con el cerebro de IA.";
    }
    return payload?.text || "No se pudo generar una sugerencia en este momento.";
  } catch (error) {
    console.error("AI Generation Error:", error);
    return "Error al conectar con el cerebro de IA.";
  }
}

export async function formatCalendarImport(rawText: string) {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch("/api/ai/format-calendar", {
      method: "POST",
      headers,
      body: JSON.stringify({ rawText }),
    });
    if (!res.ok) return null;
    const payload = await res.json().catch(() => ({}));
    return payload?.data || null;
  } catch (error) {
    console.error("Calendar Import Error:", error);
    return null;
  }
}
