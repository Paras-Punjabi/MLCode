"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { SignedIn, SignedOut, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import AdminNavLink from "./AdminNavLink";

interface NavItem {
  label: string;
  href: string;
}

export default function MobileNavMenu({ links }: { links: NavItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="cursor-pointer text-foreground"
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </Button>

      {open && (
        <div className="absolute inset-x-0 top-full border-b border-border bg-background/95 backdrop-blur-md px-4 py-4 shadow-lg">
          <div className="flex flex-col gap-3">
            <SignedIn>
              <AdminNavLink
                className="py-1.5 text-sm font-semibold tracking-widest uppercase"
                onClick={() => setOpen(false)}
              />
            </SignedIn>

            {links.map(({ label, href }) => (
              <Link
                key={label + href}
                href={href}
                onClick={() => setOpen(false)}
                className="py-1.5 text-sm font-semibold tracking-widest uppercase text-foreground hover:text-primary transition-colors"
              >
                {label}
              </Link>
            ))}

            <SignedOut>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
                <SignUpButton>
                  <Button
                    variant="outline"
                    className="w-full cursor-pointer"
                    onClick={() => setOpen(false)}
                  >
                    Register
                  </Button>
                </SignUpButton>
                <SignInButton>
                  <Button
                    className="w-full cursor-pointer"
                    onClick={() => setOpen(false)}
                  >
                    Login
                  </Button>
                </SignInButton>
              </div>
            </SignedOut>
          </div>
        </div>
      )}
    </div>
  );
}
