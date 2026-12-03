import { z } from "zod";

// IDs arrive from URLs and forms. Anything that isn't a UUID can't be an
// album or page, and would make Postgres throw instead of finding nothing.
export const isUuid = (value: string) => z.uuid().safeParse(value).success;
