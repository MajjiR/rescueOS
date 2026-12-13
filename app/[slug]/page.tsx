import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import AppDashboard from '@/components/os/AppDashboard';
import { APPS, bySlug } from '@/lib/os/apps';

// Prototype dashboards for the other VoiceLink OS apps. RescueOS has its own route (/rescue).
export const dynamicParams = false;
export const generateStaticParams = () => APPS.filter((a) => a.status === 'prototype').map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = bySlug((await params).slug);
  return { title: a ? `${a.name} · VoiceLink OS` : 'VoiceLink OS', description: a?.blurb };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const app = bySlug((await params).slug);
  if (!app || app.status !== 'prototype') notFound();
  return <AppDashboard app={app} />;
}
