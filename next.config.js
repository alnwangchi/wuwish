/** @type {import('next').NextConfig} */
module.exports = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'fxxayzfxciqugemtwepo.supabase.co',
        pathname: '/storage/v1/object/public/wuwish-site/**'
      },
      {
        protocol: 'https',
        hostname: 'fxxayzfxciqugemtwepo.supabase.co',
        pathname: '/storage/v1/object/sign/wuwish-rent-import/**'
      }
    ]
  },
  async headers() {
    const headers = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      {
        key: 'Content-Security-Policy',
        value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'"
      },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
    ];
    if (process.env.WUWISH_LIVE !== 'true') {
      headers.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
    }
    if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_SHA) {
      headers.push({ key: 'X-WuWish-Revision', value: process.env.VERCEL_GIT_COMMIT_SHA });
    }
    return [{ source: '/:path*', headers }];
  }
};
