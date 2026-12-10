import { z } from "zod";

const identity = z.object({
  id: z.number().int().positive(),
  name: z.string().max(100),
  version: z.number().int().positive(),
  sort_order: z.number().int().nonnegative(),
  archived_at: z.string().nullable(),
});
const detailValues = z.object({
  color: z
    .enum(["blue", "violet", "emerald", "amber", "rose", "slate"])
    .nullable(),
  description: z.string().max(2000).nullable(),
  reserve_minutes: z.number().int().nonnegative().max(2147483647).nullable(),
});
const editorValues = z.object({
  name: z.string().max(100),
  sortOrder: z.string().min(1).max(64),
  archived: z.enum(["true", "false"]),
});

const recoverySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("details"),
    id: z.string(),
    phaseId: z.number().int().positive(),
    label: z.string(),
    version: z.number().int().positive(),
    original: detailValues,
    requested: detailValues,
  }),
  z.object({
    kind: z.literal("editor"),
    id: z.string(),
    phaseId: z.number().int().positive().nullable(),
    label: z.string(),
    action: z.enum(["edit", "archive", "restore"]),
    previous: identity.nullable(),
    requested: editorValues,
  }),
  z.object({
    kind: z.literal("transfer"),
    id: z.string(),
    phaseId: z.number().int().positive(),
    label: z.string(),
    destinationKey: z.string(),
    taskCount: z.number().int().nonnegative(),
  }),
]);

export type PhaseRecovery = z.infer<typeof recoverySchema>;
export type PhaseDetailsRecovery = Extract<PhaseRecovery, { kind: "details" }>;
export type PhaseEditorRecovery = Extract<PhaseRecovery, { kind: "editor" }>;
export type PhaseTransferRecovery = Extract<
  PhaseRecovery,
  { kind: "transfer" }
>;
export type PhaseDetailValues = z.infer<typeof detailValues>;
export type PhaseEditorValues = z.infer<typeof editorValues>;
export type PhaseIdentity = z.infer<typeof identity>;

export function parsePhaseRecoveries(raw: string): PhaseRecovery[] {
  try {
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    return entries.flatMap((entry: unknown) => {
      const parsed = recoverySchema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}
