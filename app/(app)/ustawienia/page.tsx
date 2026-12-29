import { GlowArea } from "@/components/glass/glow";
import { GRID, SPAN } from "@/components/glass/grid";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { CategoriesCard } from "@/components/settings/categories-card";
import { PasswordCard } from "@/components/settings/password-card";
import { loadCategories } from "@/lib/server/categories";
import { loadUsage } from "@/lib/server/category-settings";
import { requireSession } from "@/lib/server/session";

export default async function SettingsPage() {
  const session = await requireSession();
  const [known, usage] = await Promise.all([loadCategories(session), loadUsage(session)]);
  const failure = known.error ?? usage.error;

  return (
    <GlowArea className={GRID}>
      {/* Błąd kategorii nie zabiera zmiany hasła. */}
      {failure ? (
        <div className={SPAN.wide}>
          <Notice alert title="Nie udało się wczytać kategorii" action={<RetryButton />}>
            {failure}
          </Notice>
        </div>
      ) : (
        <CategoriesCard index={1} categories={known.categories} usage={usage.value ?? []} />
      )}
      <PasswordCard index={2} login={session.user.login} />
    </GlowArea>
  );
}
