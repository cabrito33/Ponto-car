/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Only static artwork may enter Next's shared image cache. Vehicle media uses per-request RLS.
    localPatterns: ['/placeholders/**', '/covers/**', '/logo-dark.svg', '/logo-light.svg', '/logo.png'].map(pathname => ({ pathname, search: '' })),
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cloud.whc.pt', // Exemplo based on logo URL
      },
    ],
  },
}

module.exports = nextConfig
