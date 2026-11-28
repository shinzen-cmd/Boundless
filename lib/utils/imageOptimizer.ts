import * as ImageManipulator from 'expo-image-manipulator';
import {
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
  STORAGE_BUCKET_ID,
} from '../../constants/config';

export interface CompressImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0.0 - 1.0
  format?: ImageManipulator.SaveFormat;
}

/**
 * Compresses and resizes an image before uploading to Appwrite Storage,
 * saving bandwidth and speeding up upload/download performance.
 */
export async function compressImage(
  uri: string,
  options: CompressImageOptions = {}
): Promise<ImageManipulator.ImageResult> {
  const {
    maxWidth = 1280,
    maxHeight = 1280,
    quality = 0.8,
    format = ImageManipulator.SaveFormat.JPEG,
  } = options;

  try {
    const actions: ImageManipulator.Action[] = [];

    // Resize constraint while maintaining aspect ratio
    actions.push({
      resize: {
        width: maxWidth,
        height: maxHeight,
      },
    });

    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: quality,
      format,
    });

    return result;
  } catch (error) {
    console.warn('[ImageOptimizer] Compression fallback to original URI:', error);
    return {
      uri,
      width: 0,
      height: 0,
    };
  }
}

/**
 * Builds an optimized Appwrite Storage preview URL with on-the-fly resizing and cache parameters
 */
export function getOptimizedImageUrl(
  fileId: string,
  width?: number,
  height?: number,
  quality: number = 80
): string {
  if (!fileId) return '';
  if (fileId.startsWith('http://') || fileId.startsWith('https://') || fileId.startsWith('file://')) {
    return fileId;
  }

  let url = `${APPWRITE_ENDPOINT}/storage/buckets/${STORAGE_BUCKET_ID}/files/${fileId}/preview?project=${APPWRITE_PROJECT_ID}&quality=${quality}`;
  if (width) url += `&width=${width}`;
  if (height) url += `&height=${height}`;

  return url;
}

/**
 * Standard blurred placeholder color for progressive image loading
 */
export const ROMANTIC_IMAGE_PLACEHOLDER = '#1C1622';
