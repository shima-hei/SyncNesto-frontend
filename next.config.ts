import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
        ],
      },
      ...[
        "/shared/:path*",
        "/api/shared/:path*",
        "/api/notification-preferences",
        "/api/projects/:projectId/objectives/:path*",
        "/api/projects/:projectId/requirement-trace/:path*",
        "/api/projects/:projectId/requirement-agreements/:path*",
        "/api/projects/:projectId/requirement-workflow/:path*",
        "/api/projects/:projectId/requirement-documents/:documentId/review-requests/:path*",
        "/api/projects/:projectId/requirement-documents/:documentId/formal-approval-requests/:path*",
        "/api/projects/:projectId/requirement-documents/:documentId/formal-approval-baseline/:path*",
        "/api/projects/:projectId/requirement-verification-plans/:path*",
        "/projects/joined/:projectId/requirement-verifications/:path*",
        "/api/projects/:projectId/fixed-approvals/:approvalId/next-actions",
        "/guest-invitations/:path*",
        "/organization-invitations/:path*",
        "/api/tenants/invitations/:path*",
        "/api/guest-invitations/:path*",
        "/api/projects/:projectId/guest-invitations/:path*",
        "/api/projects/:projectId/artifact-publications/:path*",
        "/api/projects/:projectId/guest-participations/:path*",
        "/api/projects/:projectId/guest-profile/:path*",
        "/api/projects/:projectId/guest-fixed-approvals/:path*",
        "/api/projects/:projectId/guest-requirement-reviews/:path*",
        "/api/projects/:projectId/guest-requirement-approvals/:path*",
      ].flatMap((source) => {
        const sources = source.startsWith("/api/")
          ? [source, source.replace("/api/", "/api/v1/")]
          : [source];
        return sources.map((path) => ({
          source: path,
          headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
        }));
      }),
    ];
  },
};

export default nextConfig;
