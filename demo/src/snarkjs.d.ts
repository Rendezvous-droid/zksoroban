// snarkjs ships no type declarations. This covers the one call the demo makes.
declare module "snarkjs" {
  import type { SnarkjsProof } from "@zksoroban/sdk";

  export const groth16: {
    fullProve(
      input: Record<string, string>,
      wasmPath: string,
      zkeyPath: string
    ): Promise<{ proof: SnarkjsProof; publicSignals: string[] }>;
  };
}
