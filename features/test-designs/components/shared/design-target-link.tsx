"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { DesignTarget } from "../../lib/design-navigation";

export type DesignTargetHref = (
  target: DesignTarget,
  id: string,
) => string | undefined;

export function DesignTargetLink({
  kind,
  id,
  href,
  onOpen,
  children,
  className,
}: {
  kind: DesignTarget;
  id: string;
  href: DesignTargetHref;
  onOpen: (id: string) => void;
  children: ReactNode;
  className: string;
}) {
  const path = href(kind, id);
  const props = {
    "data-pattern-title": kind === "table" ? id : undefined,
    className,
  };
  if (!path)
    return (
      <button {...props} type="button" onClick={() => onOpen(id)}>
        {children}
      </button>
    );
  return (
    <Link
      {...props}
      href={path}
      prefetch={false}
      data-design-target={kind}
      data-design-id={id}
      onNavigate={(event) => {
        event.preventDefault();
        onOpen(id);
      }}
      onKeyDown={(event) => {
        if (
          event.key === " " &&
          !event.repeat &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey
        ) {
          event.preventDefault();
          onOpen(id);
        }
      }}
    >
      {children}
    </Link>
  );
}
