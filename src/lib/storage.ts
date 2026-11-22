import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../services/firebase';

/**
 * Resizes an image ensuring it doesn't exceed maxWidth/maxHeight while maintaining aspect ratio.
 */
interface ResizeOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

const resizeImage = async (file: File, options: ResizeOptions = {}): Promise<Blob | File> => {
  const { maxWidth = 1600, maxHeight = 1600, quality = 0.7 } = options;
  
  // Only process standard image types, skip SVGs as they are vector based
  if (!file.type.startsWith('image/') || file.type.includes('svg')) return file;
  
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          resolve(file);
          return;
        }

        // Use standard smoothing
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // ALWAYS Convert to JPEG for better compression unless it's a small PNG
        const outputFormat = 'image/jpeg';

        canvas.toBlob((blob) => {
          if (blob) {
            console.log(`Image resized from ${(file.size/1024).toFixed(1)}KB to ${(blob.size/1024).toFixed(1)}KB`);
            resolve(blob);
          } else {
            resolve(file);
          }
        }, outputFormat, quality);
      };
      img.onerror = () => {
        console.error("Image loading failed for resize");
        resolve(file);
      };
    };
    reader.onerror = () => {
      console.error("File reading failed for resize");
      resolve(file);
    };
  });
};

export const uploadFile = async (file: File, path: string, options: ResizeOptions = {}): Promise<string> => {
  let fileToUpload: File | Blob = file;
  
  try {
    if (file.type.startsWith('image/')) {
      // Choose defaults based on file size if not provided
      const finalOptions = {
        maxWidth: file.size > 2 * 1024 * 1024 ? 1280 : 1600,
        maxHeight: file.size > 2 * 1024 * 1024 ? 1280 : 1600,
        quality: 0.6,
        ...options
      };
      console.log(`Preparing to resize ${file.name} (${(file.size/1024).toFixed(1)}KB) with options:`, finalOptions);
      fileToUpload = await resizeImage(file, finalOptions);
    }
  } catch (error) {
    console.error("Error processing image before upload:", error);
    fileToUpload = file;
  }

  try {
    const storageRef = ref(storage, path);
    console.log(`Uploading to Firebase Storage: ${path}...`);
    const snapshot = await uploadBytes(storageRef, fileToUpload);
    console.log("Upload snapshot created, fetching URL...");
    const downloadURL = await getDownloadURL(snapshot.ref);
    return downloadURL;
  } catch (error) {
    console.warn("Storage upload failed, attempting local data URL fallback.", error);
    
    // Create base64 fallback
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        console.log("Using base64 fallback URL (Warning: large strings)");
        resolve(reader.result as string);
      };
      reader.onerror = () => {
        console.error("Fallback FileReader failed");
        reject(new Error("Upload and fallback failed"));
      };
      reader.readAsDataURL(fileToUpload);
    });
  }
};

const canvasToWebpUnderLimit = async (
  file: File,
  maxBytes = 150 * 1024
): Promise<{ blob: Blob; sizeKb: number }> => {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen'));
      el.src = ev.target?.result as string;
    };
    reader.onerror = () => reject(new Error('No se pudo cargar el archivo'));
    reader.readAsDataURL(file);
  });

  const dimensionSteps = [1600, 1280, 1024, 860];
  const qualitySteps = [0.82, 0.72, 0.62, 0.5, 0.4, 0.32];

  let bestBlob: Blob | null = null;

  for (const maxDim of dimensionSteps) {
    let width = img.width;
    let height = img.height;
    if (width > height && width > maxDim) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else if (height >= width && height > maxDim) {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualitySteps) {
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob((b) => res(b), 'image/webp', q)
      );
      if (!blob) continue;
      bestBlob = blob;
      if (blob.size <= maxBytes) {
        return { blob, sizeKb: Math.round((blob.size / 1024) * 10) / 10 };
      }
    }
  }

  if (!bestBlob) {
    throw new Error('Error al optimizar a WebP');
  }
  return { blob: bestBlob, sizeKb: Math.round((bestBlob.size / 1024) * 10) / 10 };
};

export const uploadOptimizedSeoWebp = async (
  file: File,
  folderPath: string,
  seoFileBaseName: string
): Promise<{ url: string; fileName: string; sizeKb: number }> => {
  const cleanName = (seoFileBaseName || 'propiedad-exclusiva')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  const finalFileName = `${cleanName || 'propiedad-seo'}.webp`;
  const { blob, sizeKb } = await canvasToWebpUnderLimit(file, 150 * 1024);

  const cleanFolder = folderPath.replace(/\/+$/, '');
  const fullPath = `${cleanFolder}/${finalFileName}`;

  try {
    const storageRef = ref(storage, fullPath);
    const snapshot = await uploadBytes(storageRef, blob, {
      contentType: 'image/webp',
      cacheControl: 'public,max-age=31536000',
    });
    const url = await getDownloadURL(snapshot.ref);
    return { url, fileName: finalFileName, sizeKb };
  } catch (error) {
    console.warn('Storage upload failed for WebP, falling back to Data URL.', error);
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('No se pudo convertir WebP'));
      reader.readAsDataURL(blob);
    });
    return { url, fileName: finalFileName, sizeKb };
  }
};

