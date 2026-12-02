"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { subscribeLiveEvents } from "@/lib/live-events";

/** Re-renders the current page (alerts, badges, notifications) as soon as the API reports a change. */
export function LiveEvents() {
  const router = useRouter();
  useEffect(() => subscribeLiveEvents(() => router.refresh()), [router]);
  return null;
}
