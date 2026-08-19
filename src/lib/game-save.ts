import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import type { GameState } from "@/game/sim/types";

export const loadCloudSave = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{ payload: GameState }>`
      select payload from airline_saves where user_id = ${context.userId} limit 1
    `;
    return rows[0]?.payload ?? null;
  });

export const saveCloudSave = createServerFn({ method: "POST" })
  .validator((payload: GameState) => payload)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const blob = JSON.stringify(data);
    await sql.query(
      `insert into airline_saves (user_id, payload, updated_at)
       values ($1, $2::jsonb, now())
       on conflict (user_id) do update
         set payload = excluded.payload, updated_at = now()`,
      [context.userId, blob],
    );
    return { ok: true as const };
  });
