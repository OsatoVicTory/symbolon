import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <section className="tech-grid">
      <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-28 text-center sm:px-6">
        <p className="eyebrow text-signal">404 · not found</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">This page doesn't exist.</h1>
        <p className="mt-4 text-muted">
          If someone sent you a link to approve or rebuild, check it was copied in full. Backup numbers are on your recovery sheet.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link to="/" className="btn btn-primary">
            Go to the start <ArrowRight aria-hidden size={16} />
          </Link>
          <Link to="/backup/demo" className="btn btn-secondary">
            See the live backup
          </Link>
        </div>
      </div>
    </section>
  );
}
