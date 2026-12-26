import type { NextConfig } from "next";

/** Plain files: there is no server that a plan or state could be sent to. */
const nextConfig: NextConfig = {
  output: "export",
  turbopack: { root: __dirname },
};

export default nextConfig;
