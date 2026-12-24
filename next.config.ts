import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Rin's pictures are big and rarely change: phones keep them for a day instead of asking again each time.
  async headers() {
    return [{ source: "/rin/:folder(sprite|rooms)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] }];
  },
};

export default nextConfig;
