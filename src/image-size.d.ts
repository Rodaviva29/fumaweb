// Next ships this for its own image component, without types. Only what
// `src/lib/assets.ts` uses is declared.
declare module 'next/dist/compiled/image-size' {
  export function imageSize(input: Uint8Array): { width?: number; height?: number; type?: string };
}
