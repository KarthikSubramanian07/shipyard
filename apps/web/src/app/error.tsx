"use client";

import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/ui/logo";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <LogoMark className="size-12" />
      <h1 className="font-display mt-6 text-3xl font-semibold">Rough waters</h1>
      <p className="text-muted-foreground mt-2">
        Something went wrong loading this page. It may be temporary, so try again in a moment.
      </p>
      <Button className="mt-6" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
