"use client";

import {
  MessageSquareIcon,
  UserRoundCheckIcon,
  ClipboardCheckIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";
import {
  notificationHref,
  notificationMessage,
} from "@/features/notifications/lib/notification-display";
import { NotificationTarget } from "./notification-target";
import type { NotificationRead } from "@/lib/api/generated/model";
import { formatDateTime, formatRelativeDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type Props = {
  notification: NotificationRead;
  compact?: boolean;
  showExcerpt?: boolean;
  pending?: boolean;
  linked: boolean;
  onOpen: () => Promise<string | null>;
  onNavigate?: () => void;
  onMarkRead: () => void;
};

export function NotificationItem({
  notification,
  compact = false,
  showExcerpt = true,
  pending,
  linked,
  onOpen,
  onNavigate,
  onMarkRead,
}: Props) {
  const Icon =
    notification.target_type === "fixed_approval"
      ? ClipboardCheckIcon
      : notification.type === "assigned"
        ? UserRoundCheckIcon
        : MessageSquareIcon;
  const href = notificationHref(notification);
  const unavailable =
    notification.target_status !== "available" || (linked && !href);
  const content = (
    <>
      <div
        className="flex shrink-0 flex-col items-center gap-2 pt-0.5"
        aria-hidden="true"
      >
        <Icon className="size-4 text-muted-foreground" />
        {!notification.is_read ? (
          <span className="size-1.5 rounded-full bg-foreground" />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="min-w-0 break-words">
            {notification.snapshot.project_name}
          </span>
          <time
            dateTime={notification.created_at}
            title={formatDateTime(notification.created_at)}
          >
            {formatRelativeDate(notification.created_at)}
          </time>
          <span className="sr-only">
            {notification.is_read ? "既読" : "未読"}
          </span>
        </div>
        <p
          className={cn(
            "text-sm leading-6 break-words",
            !notification.is_read && "font-medium",
          )}
        >
          {notificationMessage(notification)}
        </p>
        {notification.target_type === "fixed_approval" ? (
          <span className="text-xs text-muted-foreground">
            <Badge variant="outline">合意・承認</Badge>{" "}
            {notification.context.current_status === "requested"
              ? "依頼の固定内容を確認"
              : notification.context.current_status === "cancelled"
                ? "現在は取消済み"
                : "判断済み・結果と次の対応を確認"}
          </span>
        ) : null}
        {showExcerpt && notification.snapshot.excerpt ? (
          <p
            className={cn(
              "text-xs leading-5 whitespace-pre-wrap break-words text-muted-foreground",
              compact ? "line-clamp-2" : "line-clamp-3",
            )}
          >
            {notification.snapshot.excerpt}
          </p>
        ) : null}
        {unavailable ? (
          <p className="text-xs text-muted-foreground">
            {notification.target_status === "deleted"
              ? "この項目は削除されています"
              : notification.target_status === "forbidden"
                ? "この項目へのアクセス権限がありません"
                : "通知の対象を開けません"}
          </p>
        ) : null}
      </div>
    </>
  );
  const style = cn(
    "flex min-w-0 gap-3 px-3 py-3 text-left",
    !notification.is_read && "bg-muted/40",
  );
  if (unavailable) {
    return (
      <div className={style}>
        {content}
        {!notification.is_read ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={onMarkRead}
          >
            既読にする
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <NotificationTarget
      href={linked && href ? href : undefined}
      className={cn(
        style,
        "w-full cursor-pointer hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60",
      )}
      pending={pending}
      resolve={onOpen}
      onNavigate={onNavigate}
    >
      {content}
    </NotificationTarget>
  );
}
