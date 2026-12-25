/** @type {import('next').NextConfig} */
module.exports = {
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
    if (process.env.WUWISH_LIVE === 'true') return [];
    const headers = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_SHA) {
      headers.push({ key: 'X-WuWish-Revision', value: process.env.VERCEL_GIT_COMMIT_SHA });
    }
    return [{ source: '/:path*', headers }];
  }
};
