/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cloud.whc.pt', // Exemplo based on logo URL
      },
    ],
  },
}

module.exports = nextConfig
