"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import "swagger-ui-react/swagger-ui.css";

const SwaggerUI = dynamic(() => import("swagger-ui-react"), { ssr: false });

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-white text-black">
      <div className="border-b border-neutral-200 bg-neutral-50 px-4 py-3 font-body text-sm">
        <Link href="/" className="text-neutral-600 underline-offset-4 hover:underline">
          ← Back to studio
        </Link>
      </div>
      <SwaggerUI url="/openapi.json" docExpansion="list" defaultModelsExpandDepth={1} />
    </div>
  );
}
