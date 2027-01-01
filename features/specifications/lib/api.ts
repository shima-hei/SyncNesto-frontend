import { apiClient } from "@/lib/api/client";

export {
  listSpecificationsProjectsProjectIdSpecificationsGet as listSpecifications,
  readSpecificationProjectsProjectIdSpecificationsSpecificationIdGet as readSpecification,
  createSpecificationProjectsProjectIdSpecificationsPost as createSpecification,
  updateSpecificationProjectsProjectIdSpecificationsSpecificationIdPatch as updateSpecification,
  deleteSpecificationProjectsProjectIdSpecificationsSpecificationIdDelete as deleteSpecification,
  updateImplementationStatusProjectsProjectIdSpecificationsImplementationStatusPut as updateImplementationStatus,
  updateSpecificationStatusProjectsProjectIdSpecificationsSpecificationIdStatusPatch as updateStatus,
  specificationApprovalRequestProjectsProjectIdSpecificationsSpecificationIdApprovalRequestGet as readApprovalRequest,
  specificationCommentsProjectsProjectIdSpecificationsSpecificationIdCommentsGet as listComments,
  createSpecificationCommentProjectsProjectIdSpecificationsSpecificationIdCommentsPost as createComment,
  updateSpecificationCommentProjectsProjectIdSpecificationsSpecificationIdCommentsCommentIdPatch as resolveComment,
  specificationLinksProjectsProjectIdSpecificationsSpecificationIdLinksGet as listLinks,
  createSpecificationLinkProjectsProjectIdSpecificationsSpecificationIdLinksPost as addLink,
  deleteSpecificationLinkProjectsProjectIdSpecificationsSpecificationIdLinksLinkIdDelete as removeLink,
  specificationLinkCandidatesProjectsProjectIdSpecificationsLinkCandidatesGet as listCandidates,
  relatedSpecificationsProjectsProjectIdSpecificationsRelatedGet as relatedSpecifications,
  specificationRevisionsProjectsProjectIdSpecificationsSpecificationIdRevisionsGet as listRevisions,
  readSpecificationRevisionProjectsProjectIdSpecificationsSpecificationIdRevisionsNumberGet as readRevision,
} from "@/lib/api/generated/specifications/specifications";

export const readReviewThreadCount = (
  projectId: number,
  id: number,
  signal: AbortSignal,
) =>
  apiClient<number>(
    `/projects/${projectId}/specifications/${id}/comments/count`,
    { signal },
  );
