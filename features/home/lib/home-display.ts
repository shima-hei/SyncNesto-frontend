export function formatCalendarDate(date: string, header = false) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "UTC",
    month: "numeric",
    day: "numeric",
    ...(header ? ({ weekday: "short" } as const) : {}),
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatLongDate(date: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatWeekday(date: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "UTC",
    weekday: "short",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function homeGreeting(hour: number) {
  if (hour >= 5 && hour < 11) return "おはようございます";
  if (hour >= 11 && hour < 18) return "こんにちは";
  return "お疲れさまです";
}
