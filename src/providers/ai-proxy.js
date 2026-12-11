import { verifyApiKey } from "../auth.js";

const AI_UPSTREAMS = Object.freeze({
  gemini: Object.freeze({
    origin: "https://generativelanguage.googleapis.com",
    allowedMethods: ["POST"],
    allowedPathPattern:
      /^\/v1(?:beta)?\/models\/[A-Za-z0-9._-]+:(?:generateContent|streamGenerateContent)$/,
    requiredHeaders: ["x-goog-api-key"],
    forwardHeaders: ["content-type", "x-goog-api-key", "accept"],
    allowedQueryParams: ["alt"],
  }),
});

const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "cache-control",
  "retry-after",
  "x-request-id",
];

function proxyErrorResponse(status, code, message, corsHeaders) {
  return new Response(JSON.stringify({ ok: false, error: message }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "X-Proxy-Error": code,
      ...corsHeaders,
    },
  });
}

function hasUnsafePathSequence(rawPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return true;
  }
  return (
    rawPath.includes("..") ||
    decoded.includes("..") ||
    rawPath.includes("\\") ||
    decoded.includes("\\") ||
    rawPath.includes("//") ||
    decoded.includes("//") ||
    rawPath.includes("@") ||
    decoded.includes("@")
  );
}

function buildSanitizedQuery(searchParams, allowedParams) {
  const allowed = new Set(allowedParams);
  const filtered = new URLSearchParams();
  for (const [key, value] of searchParams.entries()) {
    if (!allowed.has(key)) {
      return null;
    }
    filtered.append(key, value);
  }
  const serialized = filtered.toString();
  return serialized ? `?${serialized}` : "";
}

/**
 * Forward authenticated requests for allowlisted AI providers as a streaming reverse proxy.
 * Consumes the Worker Authorization header and never forwards it upstream.
 */
export async function handleAiProxy(request, env, url, corsHeaders) {
  if (!verifyApiKey(request, env)) {
    return proxyErrorResponse(401, "unauthorized", "Unauthorized", corsHeaders);
  }

  const remainder = url.pathname.slice("/ai-proxy/".length);
  const slashIndex = remainder.indexOf("/");
  if (slashIndex <= 0) {
    return proxyErrorResponse(
      400,
      "invalid_path",
      "Expected path format: /ai-proxy/<provider>/<upstream-path>",
      corsHeaders
    );
  }

  const providerName = remainder.slice(0, slashIndex).toLowerCase();
  const upstream = AI_UPSTREAMS[providerName];
  if (!upstream) {
    return proxyErrorResponse(
      404,
      "unsupported_provider",
      `AI proxy provider '${providerName}' is not supported`,
      corsHeaders
    );
  }

  if (!upstream.allowedMethods.includes(request.method)) {
    return proxyErrorResponse(
      405,
      "method_not_allowed",
      `Method '${request.method}' is not allowed for provider '${providerName}'`,
      corsHeaders
    );
  }

  const upstreamPath = remainder.slice(slashIndex);
  if (hasUnsafePathSequence(upstreamPath) || !upstream.allowedPathPattern.test(upstreamPath)) {
    return proxyErrorResponse(
      400,
      "invalid_path",
      "Requested upstream path is not permitted",
      corsHeaders
    );
  }

  const sanitizedQuery = buildSanitizedQuery(url.searchParams, upstream.allowedQueryParams);
  if (sanitizedQuery === null) {
    return proxyErrorResponse(
      400,
      "invalid_query",
      "Requested query parameter is not permitted",
      corsHeaders
    );
  }

  for (const headerName of upstream.requiredHeaders) {
    const value = request.headers.get(headerName);
    if (!value || !value.trim()) {
      return proxyErrorResponse(
        400,
        "missing_provider_key",
        `Missing required header: ${headerName}`,
        corsHeaders
      );
    }
  }

  const forwardHeaders = new Headers();
  for (const headerName of upstream.forwardHeaders) {
    const value = request.headers.get(headerName);
    if (value) {
      forwardHeaders.set(headerName, value);
    }
  }

  const targetUrl = `${upstream.origin}${upstreamPath}${sanitizedQuery}`;

  let upstreamResp;
  try {
    upstreamResp = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body: request.body,
      redirect: "manual",
    });
  } catch {
    return proxyErrorResponse(
      502,
      "upstream_unreachable",
      "Failed to reach upstream AI provider",
      corsHeaders
    );
  }

  const responseHeaders = new Headers(corsHeaders);
  for (const headerName of FORWARDED_RESPONSE_HEADERS) {
    const value = upstreamResp.headers.get(headerName);
    if (value) {
      responseHeaders.set(headerName, value);
    }
  }

  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    headers: responseHeaders,
  });
}
