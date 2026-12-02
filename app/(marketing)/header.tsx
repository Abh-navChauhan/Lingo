import Image from "next/image";
import Link from "next/link";
import {
  ClerkLoaded,
  ClerkLoading,
  SignedIn,
  SignedOut,
  SignInButton,
  UserButton,
} from "@clerk/nextjs";

export const Header = () => {
  return (
    <header className="sticky top-0 z-40 w-full bg-[#163829]/95 backdrop-blur-sm border-b border-[#E6D5B8]/15">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex items-center gap-x-2.5 group">
          <Image
            src="/mascot.svg"
            height={28}
            width={28}
            alt="Lingo"
            className="transition-transform duration-200 group-hover:scale-105"
          />
          <span className="font-serif text-2xl font-normal tracking-tight text-[#E6D5B8]">
            Lingo
          </span>
        </Link>

        <nav
          aria-label="Editorial navigation"
          className="hidden md:flex items-center gap-x-8 text-xs font-semibold tracking-[0.12em] uppercase text-[#E6D5B8]/70"
        >
          <a href="#practice" className="hover:text-[#E6D5B8] transition-colors">
            Practice
          </a>
        </nav>

        <div className="flex items-center gap-x-4 text-sm font-semibold">
          <ClerkLoading>
            <span className="text-xs text-[#E6D5B8]/50">Loading…</span>
          </ClerkLoading>
          <ClerkLoaded>
            <SignedIn>
              <Link
                href="/learn"
                className="text-xs font-bold tracking-[0.08em] uppercase text-[#E6D5B8] underline underline-offset-4 decoration-[#E6D5B8]/45 hover:decoration-[#E6D5B8] transition-colors"
              >
                Open App
              </Link>
              <UserButton afterSignOutUrl="/" />
            </SignedIn>
            <SignedOut>
              <SignInButton
                mode="modal"
                afterSignInUrl="/learn"
                afterSignUpUrl="/learn"
              >
                <button
                  type="button"
                  className="text-xs font-bold tracking-[0.08em] uppercase text-[#E6D5B8] underline underline-offset-4 decoration-[#E6D5B8]/45 hover:decoration-[#E6D5B8] transition-colors"
                >
                  Sign in
                </button>
              </SignInButton>
            </SignedOut>
          </ClerkLoaded>
        </div>
      </div>
    </header>
  );
};
