export type PublicView = "leaderboards" | "event" | "awards";

/** Match only this project's public subdirectories, with or without trailing slashes. */
export function publicViewForPath(pathname: string, baseUrl: string): PublicView {
  const base = baseUrl.replace(/\/+$/, "");
  const path = pathname.replace(/\/+$/, "");
  return path === `${base}/awards` ? "awards" : path === `${base}/event` ? "event" : "leaderboards";
}

export function publicViewHref(view: PublicView, baseUrl: string): string {
  const base = `${baseUrl.replace(/\/+$/, "")}/`;
  return view === "leaderboards" ? base : `${base}${view}/`;
}
