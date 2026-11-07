import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,

  // For the container image: Next traces the server and its dependencies into
  // `.next/standalone`, so the runtime stage can leave out `node_modules` and
  // the toolchain entirely. It only adds an output directory -- `pnpm build`
  // and `pnpm start` are unaffected.
  output: 'standalone',
};

export default withMDX(config);
