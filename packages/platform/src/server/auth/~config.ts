import { drizzle } from "drizzle-orm/postgres";

import { createBetterAuthService } from "./unit";

const db = drizzle("postgresql://username:password@localhost:4321/stub");

// Stub file only for DB Schema Generation — db is never used at runtime.
export const auth = createBetterAuthService({}, db, {});
