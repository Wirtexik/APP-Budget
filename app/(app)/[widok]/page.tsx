import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";

import { glassButton } from "@/components/glass/button";
import { ViewHeader } from "@/components/shell/view-header";
import { VIEWS, findView } from "@/lib/navigation";

// Zastępczy ekran widoków, których jeszcze nie ma. Gotowy widok dostaje własny
// folder (np. app/(app)/konta/page.tsx), który ma pierwszeństwo przed tym.
export const dynamicParams = false;

export const generateStaticParams = () => VIEWS.map(({ id }) => ({ widok: id }));

type Props = { params: Promise<{ widok: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = findView((await params).widok);
  return { title: view ? `${view.label} · Budżet` : "Budżet" };
}

export default async function ViewPlaceholderPage({ params }: Props) {
  const view = findView((await params).widok);
  if (!view) notFound();

  return (
    <>
      <ViewHeader title={view.label} description={view.description} />
      <section
        className="rise glass-card max-w-xl rounded-[26px] p-6 sm:p-7"
        style={{ "--i": 1 } as CSSProperties}
      >
        <h2 className="text-lg font-semibold tracking-[-0.01em]">Ten widok jeszcze powstaje</h2>
        <p className="mt-1.5 text-[15px] text-ink-soft">
          {view.legacyHref
            ? `Pojawi się w etapie ${view.stage}. Do tego czasu to samo zrobisz w starej wersji, na tych samych danych.`
            : `To nowa funkcja, pojawi się w etapie ${view.stage}.`}
        </p>
        {view.legacyHref && (
          <Link href={view.legacyHref} className={glassButton({ className: "mt-5" })}>
            Otwórz w starej wersji
            <ArrowUpRight aria-hidden />
          </Link>
        )}
      </section>
    </>
  );
}
