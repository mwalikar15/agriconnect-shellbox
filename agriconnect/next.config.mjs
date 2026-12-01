/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  basePath: "/farmx",
  trailingSlash: true,
  env: {
    NEXT_PUBLIC_BASE_PATH: "/farmx",
  },
};

export default nextConfig;
