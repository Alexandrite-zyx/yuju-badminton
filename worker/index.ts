import handler from "vinext/server/fetch-handler"
import { showPage } from "../app/show-page"

export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const url = new URL(request.url)
    if (url.pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      return showPage()
    }
    return handler.fetch(request, env, ctx)
  },
}
