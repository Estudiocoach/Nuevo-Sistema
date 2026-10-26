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
