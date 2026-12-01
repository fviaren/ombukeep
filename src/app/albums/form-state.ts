// What a server action sends back to its form. Field values come back on
// error so nothing the owner typed is lost.
export type FormState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      fieldErrors: Partial<Record<string, string>>;
      values: Record<string, string>;
    };

export const idleFormState: FormState = { status: "idle" };
