import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InspectorFormRegistration } from "@/components/shared/detail/inspector-form-guard";

export function DesignDetailShell({
  title,
  badges,
  code,
  identifier,
  returnHref,
  returnLabel,
  onNavigate,
  register,
  actions,
  navigation,
  children,
}: {
  title: string;
  badges?: ReactNode;
  code: string;
  identifier?: string;
  returnHref: string;
  returnLabel: string;
  onNavigate?: ComponentProps<typeof Link>["onNavigate"];
  register: React.ContextType<typeof InspectorFormRegistration>;
  actions: ReactNode;
  navigation: ReactNode;
  children: ReactNode;
}) {
  return (
    <div data-design-detail="" className="flex min-w-0 flex-col gap-2.5">
      <header
        data-design-header=""
        className="@container top-0 z-20 min-w-0 border-b bg-background md:sticky"
      >
        <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1 @4xl:flex-nowrap @4xl:py-0">
          <div className="flex min-w-0 basis-full flex-wrap items-center gap-2 @2xl:flex-nowrap @4xl:flex-1">
            <Button asChild variant="ghost" size="icon-sm" className="shrink-0">
              <Link
                href={returnHref}
                onNavigate={onNavigate}
                aria-label={`${returnLabel}に戻る`}
                title={returnLabel}
              >
                <ArrowLeftIcon />
              </Link>
            </Button>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {code}
            </span>
            <h1
              className="min-w-0 max-w-[calc(100%-7rem)] text-base font-semibold wrap-anywhere @2xl:max-w-none @2xl:truncate"
              title={title}
            >
              {title}
            </h1>
            {badges && (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {badges}
              </div>
            )}
            {identifier && (
              <span
                className="hidden max-w-56 shrink-0 truncate font-mono text-xs text-muted-foreground @6xl:inline"
                title={identifier}
              >
                {identifier}
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 @4xl:shrink-0">
            {actions}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 pb-1">
          {navigation}
        </div>
      </header>
      <InspectorFormRegistration value={register}>
        {children}
      </InspectorFormRegistration>
    </div>
  );
}
