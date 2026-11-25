// Next inlines NEXT_PUBLIC_* during compilation. Reject private credentials before bundling.
const configuredKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (configuredKey && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(configuredKey)) {
  throw new Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY exige uma publishable key.');
}
const configuredOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (configuredOrigin) {
  if (!URL.canParse(configuredOrigin)) throw new Error('Origem pública do Supabase inválida.');
  const origin = new URL(configuredOrigin);
  if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL deve conter apenas a origem.');
  }
}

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
