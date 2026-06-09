import { Link } from "@tanstack/react-router";
import { LogoMark } from "@/components/Logo";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-border bg-cream/40">
      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <LogoMark className="size-8" />
            <div className="leading-tight">
              <div
                className="text-lg font-black tracking-[0.18em] text-brand"
                style={{ fontVariant: "small-caps" }}
              >
                schema
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-green">
                Planifica · Organiza · Tu plantilla
              </div>
            </div>
          </div>

          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm font-medium text-muted-foreground">
            <Link to="/" className="hover:text-brand transition-colors">
              Inicio
            </Link>
            <Link
              to="/build"
              search={{ planId: undefined }}
              className="hover:text-brand transition-colors"
            >
              Constructor
            </Link>
            <Link
              to="/versus"
              search={{ a: undefined, b: undefined }}
              className="hover:text-brand transition-colors"
            >
              1v1
            </Link>
            <Link to="/library" className="hover:text-brand transition-colors">
              Biblioteca
            </Link>
          </nav>
        </div>

        <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground">
          © {year} Schema
        </div>
      </div>
    </footer>
  );
}
