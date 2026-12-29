import type { Metadata } from "next";
import type { ReactNode } from "react";

import { FriendActions } from "@/components/friends/friend-actions";
import { ViewHeader } from "@/components/shell/view-header";

export const metadata: Metadata = { title: "Znajomi · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function FriendsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ViewHeader
        title="Znajomi"
        description="Zwroty i przelewy z osobami, które też mają Budżet"
        actions={<FriendActions />}
      />
      {children}
    </>
  );
}
