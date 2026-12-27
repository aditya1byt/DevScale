import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="text-7xl font-extrabold text-secondary mb-4">404</div>
        <h1 className="text-2xl font-bold mb-2 text-ink">Page not found</h1>
        <p className="text-secondary text-sm mb-6">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <Link href="/dashboard" className="btn primary">
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
