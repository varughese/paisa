/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.PAISA_STATIC_EXPORT === "1" ? "export" : undefined,
  devIndicators: false,
  images: {
    unoptimized: true,
  },
}

export default nextConfig
