import { CalendarCheck, CreditCard, Globe, Home, Mail, Map, Music2, Settings, ShieldCheck, Trophy, Users, User, type AppIcon } from "@/components/ui/appIcons";

export type StudentLink = {
  href: string;
  label: string;
  icon: AppIcon;
  dataTour?: string;
  match?: string[];
  external?: boolean;
};

export const learningLinks: StudentLink[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/roadmap", label: "Roadmap", icon: Map, dataTour: "nav-roadmap", match: ["/scales"] },
  { href: "/practice", label: "Practice", icon: Music2, dataTour: "nav-practice", match: ["/streak"] },
  { href: "/lessons", label: "Lessons", icon: CalendarCheck, dataTour: "nav-lessons" },
];
export const communityLinks: StudentLink[] = [
  { href: "/friends", label: "Friends", icon: Users, dataTour: "nav-friends" },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/mail", label: "Mail", icon: Mail },
];
export const accountLinks: StudentLink[] = [
  { href: "/billing/plans", label: "Plan & billing", icon: CreditCard, match: ["/billing"] },
  { href: "/account", label: "Settings", icon: Settings, dataTour: "nav-settings", match: ["/about"] },
];
export const parentLink: StudentLink = { href: "/parent", label: "Parent mode", icon: ShieldCheck };
export const profileLink: StudentLink = { href: "/profile", label: "Profile", icon: User };
export const websiteLink: StudentLink = { href: "/", label: "Website", icon: Globe, external: true };

export function currentSection(pathname: string, item: Pick<StudentLink, "href" | "match">) {
  return [item.href, ...(item.match ?? [])].some((part) => pathname === part || pathname.startsWith(part + "/"));
}
