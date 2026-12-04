import type { AlbumRole } from "@/lib/album-role";
import type { FormState } from "../../form-state";

// After an invitation is made, its link is shown once, so the owner can copy
// it. Only a hash is stored, so it can't be shown again later.
export type InviteState =
  FormState | { status: "invited"; email: string; role: AlbumRole; link: string; emailed: boolean };
