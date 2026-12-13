import { GetObjectCommand } from "@aws-sdk/client-s3";
import { makeS3 } from "./_s3";

/**
 * @param {Request} request
 * @param {any} env
 */
export default async (request, env) => {
  if (request.method !== "GET") {
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET", "Cache-Control": "no-store" },
    });
  }

  const pathname = new URL(request.url).pathname.split("/");
  if (pathname.length !== 3) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let name;
  try {
    name = decodeURIComponent(pathname[2]);
  } catch {
    return new Response("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (!name || name.includes("/") || name.includes("..")) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const obj = await makeS3(env).send(
      new GetObjectCommand({ Bucket: "imgplace", Key: `${name}` }),
    );

    if (obj.Body === undefined) {
      return new Response("Internal Server Error", {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return new Response(obj.Body.transformToWebStream(), {
      headers: {
        "Content-Type": obj.ContentType ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "NoSuchKey") {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return new Response("Internal Server Error", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }
};
