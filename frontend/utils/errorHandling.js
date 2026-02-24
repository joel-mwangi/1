export function getFriendlyErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const raw = typeof error === "string" ? error : error?.message;
  if (!raw) return fallback;

  const message = String(raw).trim();
  const lower = message.toLowerCase();

  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed")
  ) {
    return "Unable to reach the server. Please check your connection and try again.";
  }

  return message;
}

export async function getApiErrorMessage(response, fallback = "Request failed. Please try again.") {
  try {
    const data = await response.json();
    return (
      data?.error ||
      data?.detail ||
      data?.message ||
      fallback
    );
  } catch {
    return fallback;
  }
}
