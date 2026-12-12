const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest(path, { token, method = "GET", body } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(
      response.ok
        ? "The server returned an unexpected response."
        : `The request failed with status ${response.status}.`,
      response.status,
    );
  }

  const payload = await response.json();
  if (!response.ok || payload.success === false) {
    throw new ApiError(
      payload.message || `The request failed with status ${response.status}.`,
      response.status,
    );
  }
  return payload.data;
}

export function getApiErrorMessage(error) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) {
    return "Could not connect to the server. Check your connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
