import "server-only";
import { and, eq, exists, inArray, or } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { pageAudiences, pages } from "@/server/db/schema";
import type { PageScope } from "./album-access";

// The pages a scope may see: all of them for members, otherwise the pages for
// everyone and those for one of its audiences (ADR 0011). A page whose
// audiences were all deleted matches neither, so it stays hidden.
export const visiblePages = (db: Database, scope: PageScope) =>
  scope.kind === "all"
    ? undefined
    : or(
        eq(pages.visibility, "everyone"),
        exists(
          db
            .select({ pageId: pageAudiences.pageId })
            .from(pageAudiences)
            .where(
              and(
                eq(pageAudiences.pageId, pages.id),
                inArray(pageAudiences.audienceId, [...scope.audienceIds]),
              ),
            ),
        ),
      );
