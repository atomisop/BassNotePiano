import { DISCORD_INVITE_URL } from "@/lib/discord";
import { DiscordIcon } from "@/components/ui/icons";
import type { DiscordLinkState } from "@/lib/discordLinkState";
import { buttonVariants } from "@/components/ui/button";
import { DiscordConnectLink, DiscordLink } from "@/components/ui/DiscordLink";

const MESSAGES: Record<string, { text: string; good: boolean }> = {
  linked: { text: "Discord connected. You can join 30 minutes before class.", good: true },
  "linked-nojoin": { text: "Discord connected. Join the server to get your class link.", good: true },
  taken: { text: "That Discord account is already connected to someone else.", good: false },
  denied: { text: "Discord was not connected. You can try again.", good: false },
  error: { text: "Discord didn't connect. Try again.", good: false },
};

/** Lets a student connect Discord, which is how their private class call knows who to let in. */
export function DiscordConnectCard({ link, flag }: { link: DiscordLinkState; flag?: string }) {
  const message = flag ? MESSAGES[flag] : undefined;
  return (
    <>
      {!link.connected ? (
        <DiscordConnectLink className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <DiscordIcon size={17} aria-hidden /> Connect Discord
        </DiscordConnectLink>
      ) : flag === "linked-nojoin" ? (
        <DiscordLink href={DISCORD_INVITE_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <DiscordIcon size={17} aria-hidden /> Join the server
        </DiscordLink>
      ) : (
        <span className="inline-flex min-w-0 items-center gap-2 text-small text-slate-300">
          <DiscordIcon size={18} className="shrink-0" />
          <span className="truncate"><span className="sr-only">Discord connected </span>{link.name || "Discord connected"}</span>
        </span>
      )}
      {message && <p role="status" className={`basis-full text-small ${message.good ? "text-slate-300" : "text-red-400"}`}>{message.text}</p>}
    </>
  );
}
