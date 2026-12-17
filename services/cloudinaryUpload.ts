import { compressImage } from '../utils/compressImage';

export interface CloudinaryUploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

const DEFAULT_CLOUD_NAME = 'or6gslsj';
const MAX_DIMENSION_PX = 1600;
const UPLOAD_TIMEOUT_MS = 120000;

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSION_REGEX = /\.(jpe?g|png|webp)$/i;

function getFileExtension(name: string): string {
  const match = name.match(/\.([^.]+)$/);
  return match ? `.${match[1].toLowerCase()}` : '';
}

/**
 * Validates that a selected file is a JPG, PNG, or WEBP image.
 * Supports mobile browsers that occasionally leave File.type empty by falling back to extension.
 */
export function validateImageFile(file: File): void {
  if (!file) {
    throw new Error('No image file selected.');
  }

  const mime = (file.type || '').trim().toLowerCase();
  const name = (file.name || '').trim();

  if (mime) {
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new Error(`Unsupported file type (${mime}). Please upload a JPG, PNG, or WEBP image.`);
    }
    return;
  }

  if (!ALLOWED_EXTENSION_REGEX.test(name)) {
    const ext = getFileExtension(name);
    throw new Error(
      ext
        ? `Unsupported file type (${ext}). Please upload a JPG, PNG, or WEBP image.`
        : 'Unsupported file type. Please upload a JPG, PNG, or WEBP image.'
    );
  }
}

function getCloudinaryConfig(): { cloudName: string; uploadPreset: string } {
  const cloudName = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || DEFAULT_CLOUD_NAME).trim();
  const uploadPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

  if (!cloudName) {
    throw new Error('Cloudinary cloud name is missing. Set VITE_CLOUDINARY_CLOUD_NAME.');
  }

  if (!uploadPreset) {
    throw new Error(
      'Cloudinary upload preset is missing. Set VITE_CLOUDINARY_UPLOAD_PRESET to your unsigned upload preset name.'
    );
  }

  return { cloudName, uploadPreset };
}

/**
 * Shared client-side Cloudinary unsigned image uploader.
 * - Accepts JPG, PNG, and WEBP only.
 * - Compresses client-side (longest side 1600px) before upload.
 * - POSTs FormData (file, upload_preset) to Cloudinary's unsigned upload endpoint.
 * - Returns the Cloudinary HTTPS secure_url.
 */
export async function uploadImageToCloudinary(
  file: File,
  options: CloudinaryUploadOptions = {}
): Promise<string> {
  const { onProgress, signal } = options;

  if (signal?.aborted) {
    throw new Error('Photo upload was canceled.');
  }

  validateImageFile(file);
  const { cloudName, uploadPreset } = getCloudinaryConfig();

  const compressedBlob = await compressImage(file, {
    maxDimension: MAX_DIMENSION_PX,
    quality: 0.82,
    maxBytes: 800000,
  });

  if (signal?.aborted) {
    throw new Error('Photo upload was canceled.');
  }

  const formData = new FormData();
  const uploadFileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  formData.append('file', compressedBlob, uploadFileName);
  formData.append('upload_preset', uploadPreset);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

  return await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      settled = true;
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    const handleAbort = () => {
      if (!settled) {
        cleanup();
        try {
          xhr.abort();
        } catch {}
        reject(new Error('Photo upload was canceled.'));
      }
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Photo upload was canceled.'));
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.open('POST', endpoint, true);
    xhr.timeout = UPLOAD_TIMEOUT_MS;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      cleanup();

      let parsed: any = null;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        const secureUrl = typeof parsed?.secure_url === 'string' ? parsed.secure_url.trim() : '';
        if (!secureUrl || !secureUrl.startsWith('https://')) {
          reject(new Error('Cloudinary upload succeeded but did not return a valid secure_url.'));
          return;
        }
        if (onProgress) onProgress(100);
        resolve(secureUrl);
        return;
      }

      const apiMessage =
        typeof parsed?.error?.message === 'string' && parsed.error.message.trim()
          ? parsed.error.message.trim()
          : xhr.statusText || 'Unexpected server response';
      reject(new Error(`Cloudinary upload failed (${xhr.status}): ${apiMessage}`));
    };

    xhr.onerror = () => {
      if (settled) return;
      cleanup();
      reject(new Error('Network error while uploading image. Check your internet connection and try again.'));
    };

    xhr.ontimeout = () => {
      if (settled) return;
      cleanup();
      reject(new Error('Image upload timed out after 120 seconds. Please try again.'));
    };

    xhr.onabort = () => {
      if (settled) return;
      cleanup();
      reject(new Error('Photo upload was canceled.'));
    };

    xhr.send(formData);
  });
}
