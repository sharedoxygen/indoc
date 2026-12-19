export function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(
    units.length - 1,
    Math.floor(Math.log2(Math.max(bytes, 1)) / 10),
  );
  return `${Number((bytes / 1024 ** unit).toFixed(2))} ${units[unit]}`;
}

// Fetch through the authenticated API instead of opening a raw endpoint in a new tab.
export async function fetchFile(
  id: string,
  action: "preview" | "download",
  pdf = false,
) {
  const response = await fetch(
    `/api/v1/files/${action}/${encodeURIComponent(id)}`,
    {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    },
  );
  if (!response.ok) throw response;
  const type = response.headers
    .get("content-type")
    ?.split(";")[0]
    .toLowerCase();
  if (action === "preview") {
    const supported = pdf
      ? type === "application/pdf"
      : /^image\/(png|jpe?g|gif|bmp|webp)$/.test(type || "");
    if (!supported) throw new Error();
  } else if (
    (type?.includes("json") || type === "text/html") &&
    !response.headers.get("content-disposition")?.startsWith("attachment")
  ) {
    throw new Error();
  }
  return response.blob();
}

export async function downloadFile(id: string, filename: string) {
  const blob = await fetchFile(id, "download");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename.split(/[\\/]/).pop() || "Document";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
