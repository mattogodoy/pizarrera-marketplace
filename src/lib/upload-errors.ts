import { IMAGE_MAX_UPLOAD_MB } from '@/features/listings/constants';

// Error codes returned by `/api/uploads` (see src/app/api/uploads/route.ts).
// Kept as a string union so the mapping helper below catches drift via the
// exhaustive switch.
export type UploadErrorCode =
  | 'file_too_large'
  | 'bad_mime'
  | 'invalid_image'
  | 'rate_limited'
  | 'unauthorized'
  | 'file_missing'
  | 'unknown';

type Translator = (key: string, values?: Record<string, string | number>) => string;

// Maps a server-returned error code to a localized, user-facing message.
// `t` must resolve keys under `listings.new.photos.*` (which is where the
// upload-related copy lives — both PhotoUploader and AvatarPicker share it).
export function mapUploadError(code: UploadErrorCode, t: Translator): string {
  switch (code) {
    case 'file_too_large':
      return t('errorTooLarge', { maxMb: IMAGE_MAX_UPLOAD_MB });
    case 'bad_mime':
      return t('errorBadFormat');
    case 'invalid_image':
      return t('errorInvalidImage');
    case 'rate_limited':
      return t('errorRateLimited');
    case 'unauthorized':
      return t('errorUnauthorized');
    case 'file_missing':
    case 'unknown':
      return t('errorGeneric');
  }
}
