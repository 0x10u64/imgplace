import imagesRoute from "./api/images";
import userImageRoute from "./user_image";

/** @type {Object<string, Function>} */
const routes = {
  "/api/images": imagesRoute,
  "/user_image": userImageRoute,
};

export default {
  /**
   * @param {Request} request
   * @param {any} env
   */
  async fetch(request, env) {
    const clientIp = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const { success: rlSuccess } = await env.RL.limit({ key: clientIp });
    if (!rlSuccess) {
      return new Response(null, { status: 429 });
    }

    const url = new URL(request.url);

    const route =
      routes[url.pathname] ||
      (url.pathname.startsWith("/user_image/") ? routes["/user_image"] : null);

    if (route) {
      return route(request, env);
    }

    return new Response("Not Found", { status: 404 });
  },
};
