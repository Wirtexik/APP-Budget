import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AccountEditorProvider } from "@/components/accounts/account-editor";
import { NewAccountButton } from "@/components/accounts/new-account-button";
import { ViewHeader } from "@/components/shell/view-header";

export const metadata: Metadata = { title: "Konta · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function AccountsLayout({ children }: { children: ReactNode }) {
  return (
    <AccountEditorProvider>
      <ViewHeader
        title="Konta"
        description="Bank, oszczędności, portfele i gotówka w jednym miejscu"
        actions={<NewAccountButton />}
      />
      {children}
    </AccountEditorProvider>
  );
}
