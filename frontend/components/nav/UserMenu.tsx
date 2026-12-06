"use client";
import { useSyncExternalStore } from "react";
import { SignOutButton, UserAvatar } from "@clerk/nextjs";
import Link from "next/link";
import { LucideLogOut } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useAuth } from "@/contexts/auth.context";
import { getMembershipTierInfo } from "@/lib/utils";

const emptySubscribe = () => () => {};

export default function UserMenu() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { user, role } = useAuth();
  const tierInfo = getMembershipTierInfo(role);
  const userLinks = [{ label: "Profile", href: "/profile" }];

  if (!isClient || !user) {
    return (
      <div className="size-9 rounded-full bg-muted/50" aria-hidden="true" />
    );
  }
  return (
    <Popover>
      <PopoverTrigger>
        <UserAvatar
          appearance={{
            elements: {
              userAvatarBox: {
                width: "36px",
                height: "36px",
                cursor: "pointer",
              },
            },
          }}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="border-0 p-0 bg-transparent border-none rounded-md mt-2 max-w-64"
      >
        <Card className="rounded-md p-0">
          <CardContent className="p-4">
            <div className="border-b pb-2 mb-2 flex flex-row gap-2 items-center">
              <UserAvatar
                appearance={{
                  elements: {
                    userAvatarBox: {
                      width: "48px",
                      height: "48px",
                      cursor: "pointer",
                    },
                  },
                }}
              />
              <div className="font-medium min-w-0">
                <div className="truncate">{user.fullName}</div>
                <div className="text-accent text-sm truncate">@{user.username}</div>
                <Badge
                  variant="outline"
                  className={`mt-1 text-[10px] px-1.5 py-0 ${tierInfo.badgeClass}`}
                >
                  {tierInfo.label}
                </Badge>
              </div>
            </div>
            <div className="border-b pb-2 mb-2 flex flex-col gap-2 items-stretch">
              {userLinks.map((l) => (
                <Button asChild key={l.href} variant="secondary" size="sm">
                  <Link href={l.href}>{l.label}</Link>
                </Button>
              ))}
            </div>
            <SignOutButton>
              <Button
                variant="outline"
                className="cursor-pointer flex items-center gap-1 w-full"
              >
                <LucideLogOut />
                <span className="text-sm leading-none">Logout</span>
              </Button>
            </SignOutButton>
          </CardContent>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
