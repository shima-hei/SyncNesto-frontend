import { redirect } from "next/navigation";

import { HomePage } from "@/features/home/components/pages/home-page";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // 以前の「すべての作業」のブックマークを、新しい画面へ移す。
  const { view, work } = await searchParams;
  if (view === "work")
    redirect(
      typeof work === "string"
        ? `/my-work?kind=${encodeURIComponent(work)}`
        : "/my-work",
    );
  return <HomePage />;
}
