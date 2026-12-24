import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import BioView from "@/components/bio/BioView";
import BioTracker from "@/components/bio/BioTracker";
import { pageByHandle } from "@/lib/bio/store";
import { HANDLE_RE, shareMeta } from "@/lib/bio/types";
import "@/components/bio/bio-view.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

const load = cache(async (raw: string) => {
  const handle = decodeURIComponent(raw).replace(/^@/, "").toLowerCase();
  if (!HANDLE_RE.test(handle)) return null;
  const page = await pageByHandle(handle);
  return page?.published ? page : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load((await params).handle);
  if (!page) return { title: "페이지를 찾을 수 없어요", robots: { index: false } };
  const { title, description } = shareMeta(page.content, page.handle);
  const v = new Date(page.updatedAt).getTime().toString(36);
  const image = `/api/bio/og/${page.handle}?v=${v}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return {
    metadataBase: new URL(`${proto}://${host}`),
    title,
    description,
    alternates: { canonical: `/@${page.handle}` },
    openGraph: { type: "profile", title, description, url: `/@${page.handle}`, siteName: "돈작가 스튜디오", images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const page = await load((await params).handle);
  return { themeColor: page?.content.theme.bg ?? "#ffffff" };
}

export default async function Page({ params }: Props) {
  const page = await load((await params).handle);
  if (!page) notFound();
  return (
    <main className="bio-public">
      <BioView content={page.content} handle={page.handle} />
      <BioTracker handle={page.handle} />
    </main>
  );
}
