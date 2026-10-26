/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from "@google/genai";

let aiClient: GoogleGenAI | null = null;

function getAIClient() {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn("GEMINI_API_KEY no está configurada, las funciones de IA no funcionarán.");
    }
    aiClient = new GoogleGenAI({ apiKey: key || 'dummy-key-to-prevent-crash' });
  }
  return aiClient;
}

export async function generateScriptSuggestion(propertyName: string, category: string, strategy: string) {
  try {
    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Actúa como un estratega de contenido para Real Estate. 
      Tengo una propiedad llamada "${propertyName}" del tipo "${category}".
      La estrategia general del trimestre es: "${strategy}".
      Sugiere un guion corto para un Reel de Instagram que genere curiosidad y leads. 
      Devuelve la sugerencia en formato breve y profesional en español.`,
      config: {
        systemInstruction: "Eres el cerebro de Coach-OS, una IA experta en marketing inmobiliario de lujo.",
      },
    });

    return response.text || "No se pudo generar una sugerencia en este momento.";
  } catch (error) {
    console.error("AI Generation Error:", error);
    return "Error al conectar con el cerebro de IA.";
  }
}

export async function formatCalendarImport(rawText: string) {
  try {
    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Convierte este texto de un calendario de contenidos en un objeto JSON estructurado.
      El JSON debe tener un array de 'sprints', cada uno con un campo 'name', 'goal' y un array 'weeks'. 
      Cada semana debe tener 'weekNumber' y un array de 'contents'.
      Cada contenido debe tener 'title', 'format' (Reel, Carrusel, Foto, YouTube, TikTok) y 'script' si es relevante.
      Texto a convertir:
      "${rawText}"
      
      IMPORTANTE: Devuelve SOLO el JSON puro, sin bloques de código markdown.`,
      config: {
        systemInstruction: "Eres un experto en estructuración de datos para marketing. Devuelve JSON válido.",
      },
    });
    const text = response.text || '{}';
    return JSON.parse(text.replace(/```json|```/g, '').trim());
  } catch (error) {
    console.error("Calendar Import Error:", error);
    return null;
  }
}
