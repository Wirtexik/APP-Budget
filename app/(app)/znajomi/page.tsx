import { AcceptedCard } from "@/components/friends/accepted-card";
import { FriendCard } from "@/components/friends/friend-card";
import { InviteCard } from "@/components/friends/invite-card";
import { TasksCard } from "@/components/friends/tasks-card";
import { GlowArea } from "@/components/glass/glow";
import { GRID } from "@/components/glass/grid";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { friendsOnly } from "@/lib/friends";
import { loadAccepted, loadInbox } from "@/lib/server/friend-transfers";
import { loadProfile } from "@/lib/server/friends";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

const RECENT_ACCEPTED = 10;

export default async function FriendsPage() {
  const session = await requireSession();
  const today = warsawToday();
  const [{ error, ...inbox }, accepted, profile] = await Promise.all([
    loadInbox(session),
    loadAccepted(session, RECENT_ACCEPTED),
    loadProfile(session),
  ]);
  if (error) {
    return (
      <Notice alert title="Nie udało się wczytać znajomych" action={<RetryButton />}>
        {error}
      </Notice>
    );
  }

  const friends = friendsOnly(inbox.friends);
  return (
    <GlowArea className={GRID}>
      <TasksCard index={1} inbox={inbox} today={today} alone={friends.length === 0} />
      <InviteCard
        index={2}
        profile={profile}
        invited={inbox.friends.filter(({ state }) => state === "zaproszony")}
      />
      {friends.map((friend, i) => (
        <FriendCard key={friend.id} index={i + 3} friend={friend} />
      ))}
      <AcceptedCard index={friends.length + 3} result={accepted} today={today} />
    </GlowArea>
  );
}
