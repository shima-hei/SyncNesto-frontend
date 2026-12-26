import type { ReactNode } from "react";

export type ErrorPageFrameProps = {
  label: string;
  title: string;
  description: string;
};

export function ErrorPageFrame({
  label,
  title,
  description,
  children,
}: ErrorPageFrameProps & { children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-12">
      <section className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">{children}</div>
      </section>
    </main>
  );
}
