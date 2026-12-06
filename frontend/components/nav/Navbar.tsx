import Link from "next/link";
import BrandLogo from "../BrandLogo";
import { SignedIn, SignedOut, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Button } from "../ui/button";
import UserMenu from "./UserMenu";
import AdminNavLink from "./AdminNavLink";

const links = [
  { label: "Problems", href: "/problemset" },
  { label: "Features", href: "/features" },
];

export default function Navbar() {
  return (
    <div className="sticky top-0 z-40 border-b border-border/50 bg-background/90 backdrop-blur-md page-gutter-x">
      <nav className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-2">
        <Link href="/">
          <div className="flex flex-row gap-1 items-center">
            <BrandLogo className="size-9 sm:size-12 text-primary" />
            <span className="text-xl sm:text-2xl mx-1 font-semibold text-primary">
              MLCode
            </span>
          </div>
        </Link>
        <div className="flex flex-wrap items-center text-sm sm:text-base md:text-lg justify-end gap-3 sm:gap-6 md:gap-8">
          <SignedIn>
            <AdminNavLink />
          </SignedIn>
          {links.map(({ label, href }) => (
            <Link key={label + href} href={href} className="nav-link">
              {label}
            </Link>
          ))}
          <SignedOut>
            <div className="flex flex-row gap-2">
              <SignUpButton>
                <Button variant="outline" className="cursor-pointer">
                  Register
                </Button>
              </SignUpButton>
              <SignInButton>
                <Button className="cursor-pointer">Login</Button>
              </SignInButton>
            </div>
          </SignedOut>

          <SignedIn>
            <UserMenu />
          </SignedIn>
        </div>
      </nav>
    </div>
  );
}
