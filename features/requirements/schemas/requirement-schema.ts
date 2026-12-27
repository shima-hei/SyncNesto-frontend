import { commentMentionsSchema } from "@/lib/comments/mentions";
import { z } from "zod";

import { VALIDATION_MESSAGES } from "@/lib/messages/validation-message";

export const requirementDocumentSchema = z.object({
  standardChapters: z.boolean().optional(),
  title: z.string().min(1, VALIDATION_MESSAGES.required("タイトル")),
  documentCode: z
    .string()
    .min(1, VALIDATION_MESSAGES.required("ドキュメントコード")),
  status: z.string().min(1, VALIDATION_MESSAGES.selectRequired("ステータス")),
  purpose: z.string(),
  projectGoal: z.string().max(20000).optional(),
  projectScope: z.string().max(20000).optional(),
  projectCompletionCriteria: z.string().max(20000).optional(),
  targetSystemName: z.string(),
  clientName: z.string(),
  vendorName: z.string(),
  authorId: z.string(),
  reviewerId: z.string(),
  approverId: z.string(),
  approvedAt: z.string(),
});

export const requirementSchema = z.object({
  sectionId: z.string(),
  requirementCode: z.string(),
  requirementType: z
    .string()
    .min(1, VALIDATION_MESSAGES.selectRequired("種別")),
  category: z.string(),
  title: z.string().min(1, VALIDATION_MESSAGES.required("要件名")),
  description: z.string(),
  rationale: z.string(),
  acceptanceCriteria: z.string(),
  priority: z.string().min(1, VALIDATION_MESSAGES.selectRequired("優先度")),
  status: z.string().min(1, VALIDATION_MESSAGES.selectRequired("ステータス")),
  source: z.string(),
  ownerId: z.string(),
  approvedBy: z.string(),
  approvedAt: z.string(),
  changeSummary: z.string(),
  reason: z.string(),
});

export const requirementCommentSchema = z.object({
  mentions: commentMentionsSchema.optional(),
  comment: z.string().min(1, VALIDATION_MESSAGES.required("コメント")),
});

export const requirementLinkSchema = z.object({
  linkedType: z
    .string()
    .min(1, VALIDATION_MESSAGES.selectRequired("成果物の種類")),
  linkedId: z.string().min(1, VALIDATION_MESSAGES.required("参照先")),
  linkedUrl: z.string().trim(),
  status: z.string().min(1, VALIDATION_MESSAGES.selectRequired("成果物状態")),
});

export const requirementRelationSchema = z.object({
  targetType: z
    .string()
    .min(1, VALIDATION_MESSAGES.selectRequired("関連先の種類")),
  targetId: z.string().min(1, VALIDATION_MESSAGES.required("関連先")),
  relationType: z
    .string()
    .min(1, VALIDATION_MESSAGES.selectRequired("関連種別")),
  description: z.string(),
});

export const requirementTargetCommentSchema = z.object({
  mentions: commentMentionsSchema.optional(),
  body: z.string().min(1, VALIDATION_MESSAGES.required("コメント")),
  targetAnchor: z.string(),
  reason: z.string(),
});

export const requirementReviewSchema = z.object({
  reviewerId: z
    .string()
    .min(1, VALIDATION_MESSAGES.required("レビュー担当ID"))
    .refine((value) => Number.isInteger(Number(value)), {
      message: VALIDATION_MESSAGES.number("レビュー担当ID"),
    }),
  status: z.string().min(1, VALIDATION_MESSAGES.selectRequired("ステータス")),
  comment: z.string(),
  reviewedAt: z.string(),
});

export const requirementSectionSchema = z.object({
  title: z.string().min(1, VALIDATION_MESSAGES.required("セクション名")),
  sectionType: z.string().min(1, VALIDATION_MESSAGES.selectRequired("種別")),
  content: z.string(),
  sortOrder: z
    .string()
    .min(1, VALIDATION_MESSAGES.required("表示順"))
    .refine((value) => Number.isInteger(Number(value)), {
      message: VALIDATION_MESSAGES.number("表示順"),
    }),
  status: z.string().min(1, VALIDATION_MESSAGES.selectRequired("ステータス")),
});

export const requirementOpenIssueSchema = z.object({
  issueCode: z.string(),
  title: z.string().min(1, VALIDATION_MESSAGES.required("論点")),
  description: z.string(),
  impactScope: z.string(),
  relatedRequirementId: z
    .string()
    .refine(
      (value) => !value || Number.isInteger(Number(value)),
      VALIDATION_MESSAGES.number("関連要件ID"),
    ),
  assigneeId: z.string(),
  dueDate: z.string(),
  status: z.string().min(1, VALIDATION_MESSAGES.selectRequired("ステータス")),
  resolution: z.string(),
  blocksApproval: z.boolean(),
  reason: z.string(),
});

export const requirementApprovalRequestSchema = z.object({
  approverId: z
    .string()
    .min(1, VALIDATION_MESSAGES.required("承認者ID"))
    .refine((value) => Number.isInteger(Number(value)), {
      message: VALIDATION_MESSAGES.number("承認者ID"),
    }),
  comment: z.string(),
});
