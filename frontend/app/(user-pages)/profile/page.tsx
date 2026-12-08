"use client";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useUser, RedirectToSignIn } from "@clerk/nextjs";
import Loader from "@/components/Loader";
import { FaUser } from "react-icons/fa";
import { SlNotebook } from "react-icons/sl";
import { Card, CardContent } from "@/components/ui/card";
import UserProfile from "@/components/UserProfile";
import NotebooksList from "@/components/NotebooksList";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/auth.context";
import { formatDocumentTitle } from "@/lib/seo";
import { cn, getMembershipTierInfo } from "@/lib/utils";

type Tab = "profile" | "notebooks";

const VALID_TABS: Tab[] = ["profile", "notebooks"];
const PROFILE_TAB_TITLES: Record<Tab, string> = {
  profile: "Profile",
  notebooks: "Notebooks",
};

function AccountSettingsContent() {
  const { user, isLoaded, isSignedIn } = useUser();
  const { role } = useAuth();
  const tierInfo = getMembershipTierInfo(role);
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawTab = searchParams.get("tab");
  const activeTab: Tab =
    rawTab && VALID_TABS.includes(rawTab as Tab) ? (rawTab as Tab) : "profile";

  useEffect(() => {
    document.title = formatDocumentTitle(
      "Account Settings",
      PROFILE_TAB_TITLES[activeTab],
    );
  }, [activeTab]);

  const setActiveTab = (tab: Tab) => {
    router.push(`?tab=${tab}`, { scroll: false });
  };

  if (!isSignedIn && isLoaded) {
    return <RedirectToSignIn />;
  }

  if (!isLoaded) {
    return <Loader />;
  }

  const navItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "profile", label: "Profile", icon: <FaUser /> },
    { id: "notebooks", label: "Notebooks", icon: <SlNotebook /> },
  ];

  return (
    <div className="page-container page-gutter-x py-6 md:py-8">
      <div className="mb-6 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight">Account Settings</h1>
            <Badge
              variant="outline"
              className={`text-xs font-semibold ${tierInfo.badgeClass}`}
            >
              {tierInfo.label}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your profile details, security, and active notebook sessions (up to{" "}
            {tierInfo.maxNotebooks} concurrent notebook
            {tierInfo.maxNotebooks === 1 ? "" : "s"}).
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-6 md:flex-row md:gap-8">
        <aside className="w-full shrink-0 md:w-64">
          <Card>
            <CardContent className="flex flex-row gap-1.5 p-2 md:flex-col">
              {navItems.map(({ id, label, icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    "flex flex-1 cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors md:flex-none",
                    activeTab === id
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <span className="text-base">{icon}</span>
                  <span>{label}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        </aside>

        <div className="flex-1 min-w-0">
          {activeTab === "profile" && user && <UserProfile user={user} />}
          {activeTab === "notebooks" && user && (
            <NotebooksList
              isSignedIn={isSignedIn}
              isLoaded={isLoaded}
              userId={user.id}
            />
          )}
        </div>
      </div>
    </div>
  );
}

const AccountSettings = () => {
  return (
    <Suspense fallback={<Loader />}>
      <AccountSettingsContent />
    </Suspense>
  );
};

export default AccountSettings;
