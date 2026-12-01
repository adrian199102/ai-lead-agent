import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [{source:'/reset-password',headers:[
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'Cache-Control',value:'private, no-store, max-age=0'},
      {key:'X-Robots-Tag',value:'noindex, nofollow'},
      {key:'X-Frame-Options',value:'DENY'},
    ]}]
  },
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
}

export default nextConfig
