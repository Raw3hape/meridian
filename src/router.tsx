import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultErrorComponent: AppErrorComponent,
    defaultNotFoundComponent: () => (
      <main className="grid min-h-dvh place-items-center bg-bg p-6 text-fg">
        <a href="/" className="font-display text-2xl text-accent">
          Меридиан — на главную
        </a>
      </main>
    ),
  });
}
