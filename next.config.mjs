/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  /**
   * Short, plain addresses used by the new public site. Until their pages are
   * built (redesign phase 4) they lead to the existing pages. Temporary
   * (307), so browsers do not remember them.
   */
  async redirects() {
    return [
      { source: "/near-me", destination: "/dashboard", permanent: false },
      { source: "/projects", destination: "/public-projects", permanent: false },
      { source: "/projects/:id", destination: "/public-projects/:id", permanent: false },
      { source: "/report", destination: "/civic-issues/report", permanent: false },
      { source: "/ask", destination: "/ai-investigation", permanent: false },
    ];
  },
};

export default nextConfig;
