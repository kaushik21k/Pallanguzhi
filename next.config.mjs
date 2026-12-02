/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  // Allow isolated QA builds without disturbing a locally running game session.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default nextConfig;
