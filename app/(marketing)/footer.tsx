import Image from "next/image";
import Link from "next/link";

export const Footer = () => {
  return (
    <footer className="w-full bg-[#163829] text-[#E6D5B8] border-t border-[#E6D5B8]/15">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-14 pb-10 lg:pt-16 lg:pb-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-10">
          <div className="space-y-4 max-w-md">
            <Link href="/" className="inline-flex items-center gap-x-3 group">
              <Image
                src="/mascot.svg"
                height={34}
                width={34}
                alt="Lingo"
                className="transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-serif text-2xl font-normal tracking-tight text-[#E6D5B8]">
                Lingo
              </span>
            </Link>

            <p
              className="text-base sm:text-lg italic text-[#E6D5B8]/80 leading-relaxed"
              style={{ fontFamily: "var(--font-editorial), Georgia, serif" }}
            >
              Learn a little every day. Remember a little longer.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-8 gap-y-3 text-xs font-semibold tracking-[0.1em] uppercase"
          >
            <Link
              href="/"
              className="text-[#E6D5B8]/70 hover:text-[#E6D5B8] transition-colors"
            >
              Home
            </Link>
            <a
              href="#practice"
              className="text-[#E6D5B8]/70 hover:text-[#E6D5B8] transition-colors"
            >
              Practice
            </a>
            <Link
              href="/learn"
              className="text-[#E6D5B8] underline underline-offset-4 decoration-[#E6D5B8]/40 hover:decoration-[#E6D5B8] transition-colors"
            >
              Open App
            </Link>
          </nav>
        </div>

        <div className="mt-12 pt-6 border-t border-[#E6D5B8]/12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#E6D5B8]/50">
          <p>&copy; {new Date().getFullYear()} Lingo. All rights reserved.</p>
          <p>Spanish Adaptive Learning · Statistical Machine Learning Project</p>
        </div>
      </div>
    </footer>
  );
};
