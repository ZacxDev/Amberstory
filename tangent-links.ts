// Addresses on Tangent's claims page (claims.html), where the operator reviews
// Amberstory's claims. TANGENT_WEB_URL names the Tangent web app. Without a
// usable address there is no link, and callers keep their plain wording.
export const tangentDomain = "amberstory";

// The claims page under base with the given query, or "" when base is not an
// http(s) address. A query or fragment on base is dropped.
export function claimsPage(base = "", query: Record<string, string> = {}) {
  let root: URL;
  try {
    root = new URL(base.trim());
  } catch {
    return "";
  }
  if (root.protocol !== "https:" && root.protocol !== "http:") return "";
  root.search = "";
  root.hash = "";
  if (!root.pathname.endsWith("/")) root.pathname += "/";
  const page = new URL("claims.html", root);
  for (const [key, value] of Object.entries(query)) page.searchParams.set(key, value);
  return page.href;
}

// The page listing only Amberstory's claims.
export const domainPage = (base = process.env.TANGENT_WEB_URL) =>
  claimsPage(base, { domain: tangentDomain });

// The page opened at one claim, ready to review.
export const claimPage = (id: string, base = process.env.TANGENT_WEB_URL) =>
  claimsPage(base, { claim: `${tangentDomain}/${id}` });
