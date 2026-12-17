import type { Metadata } from "next";

import { EmbeddedForm } from "@/components/embed/embedded-form";

/*
 * FE-21: the page inside the feedback widget's iframe.
 *   <iframe src="https://<pulse-app>/embed/<form-slug>?key=<project-key>">
 * This is the only route other sites may frame (see headers() in
 * next.config.ts). It renders the same form as /f/<slug>, without the
 * Pulse header, and sends the project key with the answers.
 */

export const metadata: Metadata = {
  title: "Feedback | Pulse",
  // A widget, not a page: keep it out of search results
  robots: { index: false, follow: false },
};

export default async function EmbedPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { slug } = await params;
  const { key } = await searchParams;

  return <EmbeddedForm slug={slug} projectKey={typeof key === "string" ? key.trim() : ""} />;
}
