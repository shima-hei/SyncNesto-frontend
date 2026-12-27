import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BackButton } from "../navigation/back-button";
import { ErrorPageFrame } from "./error-page-frame";

export function ErrorPage({
  statusCode,
  title,
  description,
}: {
  statusCode: string;
  title: string;
  description: string;
}) {
  return (
    <ErrorPageFrame label={statusCode} title={title} description={description}>
      <BackButton />
      <Button asChild>
        <Link href="/">ホームへ戻る</Link>
      </Button>
    </ErrorPageFrame>
  );
}
