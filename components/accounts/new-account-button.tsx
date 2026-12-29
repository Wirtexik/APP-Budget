"use client";

import { Plus } from "lucide-react";

import { useAccountEditor } from "@/components/accounts/account-editor";
import { glassButton } from "@/components/glass/button";

export function NewAccountButton() {
  const { openNew } = useAccountEditor();
  return (
    <button type="button" onClick={openNew} className={glassButton()}>
      <Plus aria-hidden />
      Nowe konto
    </button>
  );
}
