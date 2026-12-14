import { randomUUID } from "node:crypto";

import { makeS3 } from "../_s3";

import { PutObjectCommand } from "@aws-sdk/client-s3";

/**
 * @param {Request} request
 * @param {any} env
 */
export default async (request, env) => {
  try {
    await env.DB.prepare(
      `
      CREATE TABLE IF NOT EXISTS images (
        id TEXT PRIMARY KEY,
        file_name TEXT
      )
    `,
    ).run();
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : "DB init error",
      },
      { status: 500 },
    );
  }

  const s3 = makeS3(env);

  if (request.method === "GET") {
    try {
      const { results } = await env.DB.prepare(
        `
        SELECT id, file_name as fileName FROM images
      `,
      ).all();

      const images = await Promise.all(
        results.map(
          /**
           * @param {any} image
           */
          async (image) => {
            return {
              ...image,
              fileUrl: image.fileName
                ? `/user_image/${encodeURIComponent(image.fileName)}`
                : null,
            };
          },
        ),
      );

      return Response.json(images, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "GET error" },
        { status: 500 },
      );
    }
  }

  if (request.method === "POST") {
    try {
      const formData = await request.formData();

      const match = /^(-?\d+),(-?\d+)$/.exec(String(formData.get("id") || ""));
      const x = match ? Number(match[1]) : NaN;
      const y = match ? Number(match[2]) : NaN;

      if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < -4 ||
        x > 4 ||
        y < -4 ||
        y > 4
      ) {
        return Response.json(
          {
            error: "Coordinate must be X,Y with X and Y between -4 and 4",
          },
          { status: 400 },
        );
      }

      const id = `${x},${y}`;

      const file = formData.get("file") || null;

      let fileName = null;
      if (file && typeof file === "object" && file.name) {
        if (file.size > 16 * 1024 * 1024) {
          return Response.json(
            { error: "Image must be 16 MB or smaller" },
            { status: 400 },
          );
        }

        /** @type {Object<string, string>} */
        const ALLOWED_TYPES = {
          "image/png": "png",
          "image/jpeg": "jpg",
          "image/gif": "gif",
          "image/webp": "webp",
        };

        if (!ALLOWED_TYPES[file.type]) {
          return Response.json(
            { error: "Only PNG, JPEG, GIF, and WebP formats are allowed." },
            { status: 400 },
          );
        }

        const buffer = new Uint8Array(await file.arrayBuffer());

        let detectedType = null;

        if (
          buffer.length >= 8 &&
          buffer[0] === 0x89 &&
          buffer[1] === 0x50 &&
          buffer[2] === 0x4e &&
          buffer[3] === 0x47 &&
          buffer[4] === 0x0d &&
          buffer[5] === 0x0a &&
          buffer[6] === 0x1a &&
          buffer[7] === 0x0a
        )
          detectedType = "image/png";

        if (
          buffer.length >= 3 &&
          buffer[0] === 0xff &&
          buffer[1] === 0xd8 &&
          buffer[2] === 0xff
        )
          detectedType = "image/jpeg";

        if (
          buffer.length >= 6 &&
          buffer[0] === 0x47 &&
          buffer[1] === 0x49 &&
          buffer[2] === 0x46 &&
          buffer[3] === 0x38 &&
          (buffer[4] === 0x37 || buffer[4] === 0x39) &&
          buffer[5] === 0x61
        )
          detectedType = "image/gif";

        if (
          buffer.length >= 12 &&
          buffer[0] === 0x52 &&
          buffer[1] === 0x49 &&
          buffer[2] === 0x46 &&
          buffer[3] === 0x46 &&
          buffer[8] === 0x57 &&
          buffer[9] === 0x45 &&
          buffer[10] === 0x42 &&
          buffer[11] === 0x50
        )
          detectedType = "image/webp";

        if (!detectedType || detectedType !== file.type) {
          return Response.json(
            { error: "File content doesn't match an allowed image type" },
            { status: 400 },
          );
        }

        fileName = `${randomUUID()}.${ALLOWED_TYPES[detectedType]}`;

        await s3.send(
          new PutObjectCommand({
            Bucket: "imgplace",
            Key: fileName,
            Body: buffer,
            ContentType: detectedType,
          }),
        );
      }

      await env.DB.prepare(
        `
        INSERT OR REPLACE INTO images (id, file_name)
        VALUES (?, ?)
      `,
      )
        .bind(id, fileName)
        .run();

      return Response.json(
        {
          id,
          fileName,
          fileUrl: fileName
            ? `/user_image/${encodeURIComponent(fileName)}`
            : null,
        },
        { status: 201 },
      );
    } catch (err) {
      return Response.json(
        {
          error: err instanceof Error ? err?.message : "POST error",
        },
        { status: 500 },
      );
    }
  }

  return new Response("Method Not Allowed", {
    status: 405,
    headers: { Allow: "GET, POST", "Cache-Control": "no-store" },
  });
};
