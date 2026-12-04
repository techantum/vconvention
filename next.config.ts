import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["pg"],
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/dashboard/roles-permissions",
          destination: "/role-management",
        },
        {
          source: "/dashboard/add-edit-role-and-permissions",
          destination: "/role-management/editor",
        },
      ],
    };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
