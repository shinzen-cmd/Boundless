import { useState } from 'react';
import { apiUploadFile } from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';

export default function useUpload() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (asset: {
    uri: string;
    mimeType?: string;
    name?: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const mime =
        asset.mimeType ||
        (asset.uri.endsWith('.m4a') ? 'audio/m4a' : 'image/jpeg');
      const bucket =
        mime.includes('audio') || asset.uri.endsWith('.m4a')
          ? 'audio'
          : 'photos';
      const url = await apiUploadFile(bucket, asset.uri, mime);
      return { url };
    } catch (err) {
      const formatted = formatAppError(err, 'storage');
      setError(formatted);
      throw new Error(formatted);
    } finally {
      setLoading(false);
    }
  };

  return [upload, { loading, error }] as const;
}
