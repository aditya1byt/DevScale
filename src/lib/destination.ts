export function destination(path: string | null) {
  if (!path) return "/dashboard";
  try {
    const base = "https://local.invalid";
    const url = new URL(path, base);
    if (
      url.origin !== base ||
      !/^\/(dashboard(?:\/.*)?|invite)$/.test(url.pathname)
    )
      return "/dashboard";
    return url.pathname + url.search;
  } catch {
    return "/dashboard";
  }
}
