import { Readable } from 'stream';
import cloudinary from '../config/cloudinary.js';
import { env } from '../config/env.js';
import ApiError from './ApiError.js';

const hasCloudinaryCredentials = () =>
  [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET]
    .every((value) => value && !/^your_|^placeholder$/i.test(value));

export const uploadToCloudinary = (buffer, folder, resourceType = 'auto') => {
  if (!hasCloudinaryCredentials()) {
    return Promise.reject(new ApiError(503, 'File storage is not configured. Add valid Cloudinary credentials on the server.'));
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder, resource_type: resourceType },
      (error, result) => {
        if (error) {
          let message = 'Cloudinary rejected the upload. Verify the Cloudinary credentials and try again.';
          if (/cloud_name mismatch/i.test(error.message || '')) {
            message = 'Cloudinary cloud name does not match the API credentials. Copy the cloud name, API key, and API secret from the same Cloudinary environment.';
          } else if (error.http_code === 403) {
            message = 'Cloudinary denied this upload (403). Check that the API key is active, has upload permissions, and belongs to an environment where uploads are enabled.';
          }
          return reject(new ApiError(502, message));
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    Readable.from(buffer).pipe(uploadStream);
  });
};
