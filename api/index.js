// Vercel entry point. All /api/* routes run the same handler as the Cloudflare Worker.
import worker from "../worker/index.js";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const route = url.searchParams.get("route");
    if (route) {
      url.pathname = `/api/${route}`;
      url.searchParams.delete("route");
    }
    const body = request.method === "POST" ? await request.text() : undefined;
    return worker.fetch(new Request(url, { method: request.method, headers: request.headers, body }), process.env);
  },
};
