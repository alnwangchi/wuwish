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
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }];
  }
};
