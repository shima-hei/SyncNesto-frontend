"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ImageOffIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { apiClient } from "@/lib/api/client";
import {
  getTenantSelectionSnapshot,
  subscribeTenantSelection,
} from "@/lib/api/tenant-context";
import { externalImageHost } from "@/lib/external-images";
import { bodyImageId, bodyImagePrefix } from "@/lib/markdown-body-images";
import { ExternalImageGate } from "./external-image-gate";

// 招待ゲストの画面では、通常の本文画像APIの代わりに共有用の取得先を使う。
export const SharedImagePath = createContext<string | null>(null);

export function MarkdownImage({
  src,
  alt = "",
  inert,
  thumbnail = false,
}: {
  src?: string;
  alt?: string;
  inert?: boolean;
  thumbnail?: boolean;
}) {
  const sharedPath = useContext(SharedImagePath);
  const tenant = useSyncExternalStore(
    subscribeTenantSelection,
    getTenantSelectionSnapshot,
    () => undefined,
  );
  const label = alt || "本文画像";
  if (!src) return <ImageUnavailable label={label} />;
  if (src.startsWith(`${bodyImagePrefix}pending/`)) {
    return (
      <span
        data-anchor-ignore=""
        data-anchor-image=""
        className="text-muted-foreground"
      >
        画像をアップロード中
      </span>
    );
  }
  const id = bodyImageId(src);
  if (id) {
    const path = `${sharedPath ?? "/body-images"}/${id}`;
    return (
      <AuthorizedImage
        key={`${tenant}:${path}`}
        path={path}
        label={label}
        alt={alt}
        thumbnail={thumbnail}
      />
    );
  }
  if (inert) {
    return (
      <span data-anchor-ignore="" data-anchor-image="">
        画像: {alt}（{src}）
      </span>
    );
  }
  return (
    <ExternalImageGate
      key={src}
      source={src}
      label={alt || "画像"}
      host={externalImageHost(src)}
    >
      <ExternalImage src={src} alt={alt} label={label} />
    </ExternalImageGate>
  );
}

function ExternalImage({
  src,
  alt,
  label,
}: {
  src: string;
  alt: string;
  label: string;
}) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <ImageUnavailable label={label} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      data-anchor-ignore=""
      className="h-auto max-w-full"
      onError={() => setFailed(true)}
    />
  );
}

function ImageUnavailable({ label }: { label: string }) {
  return (
    <span
      data-anchor-ignore=""
      data-anchor-image=""
      className="inline-flex items-center gap-1 text-sm text-muted-foreground"
    >
      <ImageOffIcon className="size-4" aria-hidden="true" />
      {label}を表示できません
    </span>
  );
}

function AuthorizedImage({
  path,
  label,
  alt,
  thumbnail,
}: {
  path: string;
  label: string;
  alt: string;
  thumbnail: boolean;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [result, setResult] = useState<string | false | null>(null);
  useEffect(() => {
    const element = anchor.current;
    if (!element) return;
    const abort = new AbortController();
    let url: string | undefined;
    function load() {
      void apiClient<Blob>(path, {
        method: "GET",
        responseType: "blob",
        signal: abort.signal,
      })
        .then((blob) => {
          if (abort.signal.aborted) return;
          url = URL.createObjectURL(blob);
          setResult(url);
        })
        .catch(() => {
          if (!abort.signal.aborted) setResult(false);
        });
    }
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              if (!entry.isIntersecting) return;
              observer?.disconnect();
              load();
            },
            { rootMargin: thumbnail ? "0px" : "240px" },
          );
    if (observer) observer.observe(element);
    else load();
    return () => {
      observer?.disconnect();
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, thumbnail]);

  if (thumbnail)
    return (
      <span
        ref={anchor}
        className="block h-18 w-full overflow-hidden rounded-sm border bg-muted/35"
        data-anchor-ignore=""
        data-anchor-image=""
      >
        {result && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={result}
            alt={alt}
            decoding="async"
            className="size-full object-contain"
            onError={() => setResult(false)}
          />
        )}
      </span>
    );

  return (
    <span
      ref={anchor}
      data-anchor-ignore=""
      data-anchor-image=""
      className="inline-block max-w-full align-middle"
    >
      {result === false ? (
        <ImageUnavailable label={label} />
      ) : result ? (
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label={`${label}を拡大`}
              title={label}
              className="block max-w-full rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={result}
                alt={alt}
                decoding="async"
                className="h-auto max-w-full"
                onError={() => setResult(false)}
              />
            </button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="sm:max-w-4xl">
            <DialogTitle className="me-8 break-words">{label}</DialogTitle>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={result}
              alt={alt}
              className="mx-auto max-h-[75dvh] w-auto max-w-full object-contain"
            />
          </DialogContent>
        </Dialog>
      ) : (
        <span className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground">
          <Spinner aria-hidden="true" /> {label}を読み込み中
        </span>
      )}
    </span>
  );
}
