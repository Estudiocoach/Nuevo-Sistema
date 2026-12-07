import type { jsPDF } from 'jspdf';

export const LOGO_URL = "https://i.ibb.co/ns0BghnP/Group-135-Photoroom.png";

export const addLogoToPDF = async (doc: jsPDF, x: number, y: number, w: number = 15, h: number = 15): Promise<void> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => {
      try {
        doc.addImage(img, 'PNG', x, y, w, h);
      } catch (err) {
        console.error("Error adding image to PDF", err);
      }
      resolve();
    };
    img.onerror = () => {
      console.warn("Failed to load PDF logo due to CORS, skipping logo.");
      resolve();
    };
    img.src = LOGO_URL;
  });
};
