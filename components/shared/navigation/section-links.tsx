export function SectionLinks({
  label = "このページの内容",
  sections,
}: {
  label?: string;
  sections: readonly { id: string; name: string }[];
}) {
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap gap-x-4 gap-y-1 border-y py-2 text-sm"
    >
      {sections.map(({ id, name }) => (
        <a
          key={id}
          href={`#${id}`}
          className="rounded-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {name}
        </a>
      ))}
    </nav>
  );
}
