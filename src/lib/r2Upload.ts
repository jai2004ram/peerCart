import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';

/**
 * Compresses an image client-side (max width 1080px, JPEG 0.7 quality)
 * before uploading, reducing file size by ~80-90%.
 */
export async function compressImage(uri: string): Promise<{ uri: string; base64?: string }> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1080 } }],
    {
      compress: 0.7,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    }
  );
  return { uri: result.uri, base64: result.base64 };
}

/**
 * Uploads a compressed image to Cloudflare R2 (if EXPO_PUBLIC_R2_UPLOAD_URL is set)
 * or falls back to Supabase Storage ('listing-images' bucket).
 */
export async function uploadListingImage(
  userId: string,
  uri: string,
  index: number
): Promise<string> {
  const compressed = await compressImage(uri);
  const fileName = `${userId}/${Date.now()}_${index}.jpg`;

  const r2Endpoint = process.env.EXPO_PUBLIC_R2_UPLOAD_URL;
  const r2PublicBase = process.env.EXPO_PUBLIC_R2_PUBLIC_URL;

  if (r2Endpoint && r2PublicBase) {
    const formData = new FormData();
    formData.append('file', {
      uri: compressed.uri,
      name: fileName,
      type: 'image/jpeg',
    } as any);
    formData.append('key', fileName);

    const res = await fetch(r2Endpoint, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      throw new Error(`R2 upload failed (${res.status})`);
    }
    return `${r2PublicBase.replace(/\/$/, '')}/${fileName}`;
  }

  // Fallback to Supabase Storage if R2 env vars are not configured yet
  const response = await fetch(compressed.uri);
  const blob = await response.blob();
  const { error } = await supabase.storage
    .from('listing-images')
    .upload(fileName, blob, { contentType: 'image/jpeg', upsert: true });

  if (error) throw error;
  const { data } = supabase.storage.from('listing-images').getPublicUrl(fileName);
  return data.publicUrl;
}
