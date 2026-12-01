import type { NextConfig } from "next";

// The Firebase project's hosted auth domain (serves Google sign-in's /__/auth/handler).
const firebaseAuthHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "project-atlas-6580b.firebaseapp.com";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [{ source: "/", destination: "/today", permanent: false }];
  },
  async rewrites() {
    // Same-origin proxy for Firebase's sign-in helper pages (ADR-026). Safari and other
    // browsers that partition third-party storage break Google sign-in when the helper
    // runs on *.firebaseapp.com. With NEXT_PUBLIC_FIREBASE_AUTH_PROXY=true the app uses its
    // own host as authDomain and these rewrites forward the helper pages to Firebase.
    return [
      { source: "/__/auth/:path*", destination: `https://${firebaseAuthHost}/__/auth/:path*` },
      { source: "/__/firebase/:path*", destination: `https://${firebaseAuthHost}/__/firebase/:path*` },
    ];
  },
};

export default nextConfig;
