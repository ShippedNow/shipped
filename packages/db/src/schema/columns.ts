import { sql } from "drizzle-orm";
import { snakeCase, timestamp, uuid } from "drizzle-orm/pg-core";

/** Time-ordered primary key. uuidv7() is built into Postgres 18. */
export const id = () => uuid().primaryKey().default(sql`uuidv7()`);

export const ts = () => timestamp({ withTimezone: true });

export const createdAt = () => ts().notNull().defaultNow();
export const updatedAt = () =>
  ts()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** Tables are declared with camelCase keys and stored with snake_case column names. */
export const pgTable = snakeCase.table;
