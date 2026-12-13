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

        fileName = `${randomUUID()}.${file.name}`;

        await s3.send(
          new PutObjectCommand({
            Bucket: "imgplace",
            Key: fileName,
            Body: new Uint8Array(await file.arrayBuffer()),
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
