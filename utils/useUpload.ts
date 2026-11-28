import { useState } from 'react';
import { apiUploadFile } from '../lib/supabase/api';

export default function useUpload() {
  const [loading, setLoading] = useState(false);

  const upload = async (asset: { uri: string; mimeType?: string; name?: string }) => {
    setLoading(true);
    try {
      const mime = asset.mimeType || (asset.uri.endsWith('.m4a') ? 'audio/m4a' : 'image/jpeg');
      const bucket = mime.includes('audio') || asset.uri.endsWith('.m4a') ? 'audio' : 'photos';
      const url = await apiUploadFile(bucket, asset.uri, mime);
      return { url };
    } finally {
      setLoading(false);
    }
  };

  return [upload, { loading }] as const;
}
