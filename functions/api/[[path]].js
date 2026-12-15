// Cloudflare Pages same-origin API proxy.
// Set BACKEND_ORIGIN to the HTTPS origin of the existing RecapForge backend.
export async function onRequest({ request, env }) {
  // Keep production proxy usable even when a Pages environment variable was not set.
  // An explicit BACKEND_ORIGIN still takes precedence.
  const configuredOrigin = env.BACKEND_ORIGIN || 'https://recapforge-api.onrender.com';
  if (!configuredOrigin) {
    return new Response(
      JSON.stringify({ success: false, error: "Backend proxy is not configured. Set BACKEND_ORIGIN in Cloudflare Pages settings." }),
      { status: 503, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } }
    );
  }

  let backend;
  try {
    backend = new URL(configuredOrigin);
  } catch {
    return new Response("Invalid BACKEND_ORIGIN configuration.", { status: 500 });
  }

  if (backend.protocol !== "https:" || backend.username || backend.password || backend.pathname !== "/" || backend.search || backend.hash) {
    return new Response("BACKEND_ORIGIN must be an HTTPS origin only, without credentials, path, query, or fragment.", { status: 500 });
  }

  const incoming = new URL(request.url);
  const upstreamUrl = new URL(incoming.pathname + incoming.search, backend.origin);
  const headers = new Headers(request.headers);
  headers.delete("host");
  // The Pages Function calls the backend server-to-server; do not forward
  // the browser Origin header into backend CORS validation.
  headers.delete("origin");
  headers.delete("referer");

  try {
    const upstreamRequest = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual"
    });
    const upstreamResponse = await fetch(upstreamRequest);
    const responseHeaders = new Headers(upstreamResponse.headers);
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders
    });
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: "Unable to reach the RecapForge backend. Check that the backend is running." }),
      { status: 502, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } }
    );
  }
}