import { type ReactNode, useEffect } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { MotionConfig } from "motion/react";

import "~/styles/index.css";

import "@fontsource-variable/quicksand";
import "@fontsource-variable/noto-sans-sc";
import "@fontsource/monaspace-argon/400.css";
import "@fontsource/monaspace-argon/600.css";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

interface ManifestRoute {
  id: string;
  path?: string;
  module: string;
  imports?: string[];
  css?: string[];
}

interface RouterManifest {
  routes: Record<string, ManifestRoute>;
}

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
}

const SKIP_PREFETCH_ROUTES = new Set(["routes/not-found", "routes/specimen"]);
let didPrefetchRoutes = false;

function shouldSkipPrefetch(): boolean {
  const conn = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  return Boolean(
    conn?.saveData || conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g",
  );
}

function prefetchAllRoutes(): void {
  if (didPrefetchRoutes || shouldSkipPrefetch()) return;
  const manifest = (window as Window & { __reactRouterManifest?: RouterManifest })
    .__reactRouterManifest;
  if (!manifest) return;
  didPrefetchRoutes = true;

  const existingModules = new Set<string>();
  const existingStyles = new Set<string>();
  for (const link of document.head.querySelectorAll<HTMLLinkElement>("link[href]")) {
    const href = link.getAttribute("href");
    if (!href) continue;
    if (link.rel === "modulepreload") existingModules.add(href);
    if (link.rel === "stylesheet" || (link.rel === "prefetch" && link.as === "style")) {
      existingStyles.add(href);
    }
  }

  const modules = new Set<string>();
  const styles = new Set<string>();
  for (const route of Object.values(manifest.routes)) {
    if (SKIP_PREFETCH_ROUTES.has(route.id) || route.path === "*") continue;
    if (!existingModules.has(route.module)) modules.add(route.module);
    for (const href of route.imports ?? []) {
      if (!existingModules.has(href)) modules.add(href);
    }
    for (const href of route.css ?? []) {
      if (!existingStyles.has(href)) styles.add(href);
    }
  }

  const fragment = document.createDocumentFragment();
  for (const href of modules) {
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = href;
    fragment.appendChild(link);
  }

  const supportsPrefetch = document.createElement("link").relList.supports("prefetch");
  for (const href of styles) {
    if (supportsPrefetch) {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.as = "style";
      link.href = href;
      fragment.appendChild(link);
    } else {
      fetch(href, { credentials: "same-origin" }).catch(() => {});
    }
  }

  document.head.appendChild(fragment);
}

export default function App() {
  useEffect(() => {
    if (!import.meta.env.PROD || didPrefetchRoutes) return;

    let idleId: number | undefined;
    let timeoutId: number | undefined;

    const schedule = () => {
      if (typeof requestIdleCallback === "function") {
        idleId = requestIdleCallback(() => prefetchAllRoutes(), { timeout: 2000 });
      } else {
        timeoutId = window.setTimeout(prefetchAllRoutes, 200);
      }
    };

    if (document.readyState === "complete") {
      schedule();
    } else {
      window.addEventListener("load", schedule, { once: true });
    }

    return () => {
      window.removeEventListener("load", schedule);
      if (idleId !== undefined) cancelIdleCallback(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <Outlet />
    </MotionConfig>
  );
}
