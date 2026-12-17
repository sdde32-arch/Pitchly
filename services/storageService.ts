import { uploadImageToCloudinary } from './cloudinaryUpload';

export const storageService = {
  uploadPaymentProof: async (
    _bookingId: string,
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
  ): Promise<string> => {
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new Error('File is too large. Maximum size is 10MB.');
    }

    return await uploadImageToCloudinary(file, { onProgress, signal });
  },

  uploadPitchPhoto: async (
    userId: string,
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
  ): Promise<string> => {
    if (!userId) {
      throw new Error('User authentication required to upload pitch photos.');
    }

    return await uploadImageToCloudinary(file, { onProgress, signal });
  },
};
