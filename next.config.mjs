/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,

  // For the container image: Next traces the server and its dependencies into
  // `.next/standalone`, so the runtime stage can leave out `node_modules` and
  // the toolchain entirely. It only adds an output directory -- `pnpm build`
  // and `pnpm start` are unaffected.
  output: 'standalone',

  experimental: {
    // Every request passes through `src/proxy.ts`, and Next buffers a body on
    // the way: past this size it is cut short, 10 MB unless told otherwise.
    // An exported site is its pictures too, and is uploaded whole to be
    // imported -- see `src/lib/editor/backup.ts`, which has the real limit.
    proxyClientMaxBodySize: '260mb',
  },
};

export default config;
