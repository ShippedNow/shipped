import { findOrganization, type Labels, labelsFor } from "@shipped/planning";
import { cache } from "react";
import { getDb } from "./db";

/** What this organization calls its records, read once per request. */
export const getLabels = cache(
  async (): Promise<Labels> => labelsFor(await findOrganization(getDb())),
);
