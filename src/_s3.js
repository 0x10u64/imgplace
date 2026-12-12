import { S3Client } from "@aws-sdk/client-s3";

/**
 * @param {any} env
 * @returns {S3Client}
 */
export const makeS3 = (env) =>
  new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    credentials: {
      accessKeyId: env.S3_KEY_ID,
      secretAccessKey: env.S3_APPLICATION_KEY,
    },
  });
