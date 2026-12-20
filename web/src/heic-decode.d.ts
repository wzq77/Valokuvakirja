declare module "heic-decode" {
  const decode: (opts: { buffer: ArrayBuffer | Uint8Array }) => Promise<{ width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> }>;
  export default decode;
}
