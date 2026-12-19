import { cn } from "@/lib/utils";

export const sectionTargetClass =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-primary";

export function SectionLinks({
  label = "このページの内容",
  sections,
  variant = "inline",
  className,
}: {
  label?: string;
  sections: readonly { id: string; name: string }[];
  variant?: "inline" | "outline";
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "flex flex-wrap",
        variant === "outline"
          ? "gap-1 rounded-md bg-muted/25 p-2 text-xs xl:flex-col"
          : "gap-x-4 gap-y-1 border-y py-2 text-sm",
        className,
      )}
    >
      {sections.map(({ id, name }) => (
        <a
          key={id}
          href={`#${id}`}
          className={cn(
            variant === "outline"
              ? "rounded px-2 py-1 hover:bg-accent hover:text-foreground"
              : "rounded-sm text-primary underline underline-offset-4",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          )}
        >
          {name}
        </a>
      ))}
    </nav>
  );
}
