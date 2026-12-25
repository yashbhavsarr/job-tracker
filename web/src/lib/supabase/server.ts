import "server-only";

import { cookies } from "next/headers";
import { createSessionClient } from "./session";

export async function createClient({ writable = false } = {}) {
  const store = await cookies();
  return createSessionClient({
    getAll: () => store.getAll(),
    setAll(changes) {
      // Server Components are read-only. The proxy handles their refresh writes.
      if (!writable) return;
      for (const { name, value, options } of changes) {
        store.set(name, value, options);
      }
    },
  });
}
