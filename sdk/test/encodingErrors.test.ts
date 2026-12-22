/**
 * Boundary and error-path tests for the encoding functions, added to close
 * gaps mutation testing (`npm run test:mutation`) found in the other suites.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { buildPoseidonOpt } from "circomlibjs";

import { poseidon } from "../src/poseidon";
import { formatProof, formatVerifyingKey } from "../src/proof";
import { deserializeProof, serializeProof } from "../src/serialize";
import { SnarkjsProof, SorobanZkError, SorobanZkErrorCode, VerificationKey } from "../src/types";
import { VALID_PUBLIC_SIGNALS, VALID_SNARKJS_PROOF } from "./fixtures";

const FIELD_MODULUS =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

function throwsWith(fn: () => unknown, code: SorobanZkErrorCode, message: string | RegExp): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof SorobanZkError);
    assert.equal(error.code, code);
    if (typeof message === "string") {
      assert.equal(error.message, message);
    } else {
      assert.match(error.message, message);
    }
    return true;
  });
}

function loadVk(): VerificationKey {
  return JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, "../../circuits/range_proof/setup/verification_key.json"),
      "utf8"
    )
  );
}

// --- formatProof ------------------------------------------------------------

test("formatProof accepts expiryLedger at the u32 maximum", () => {
  const { publicInputs } = formatProof(VALID_SNARKJS_PROOF, VALID_PUBLIC_SIGNALS, 0xffffffff);
  assert.equal(publicInputs[1].toString("hex"), "ffffffff".padStart(64, "0"));
});

test("formatProof rejects negative, fractional and oversized expiryLedger values", () => {
  for (const expiry of [-1, 1.5, 0x1_0000_0000]) {
    throwsWith(
      () => formatProof(VALID_SNARKJS_PROOF, VALID_PUBLIC_SIGNALS, expiry),
      SorobanZkErrorCode.INVALID_PUBLIC_INPUT,
      "expiryLedger must be an unsigned 32-bit integer"
    );
  }
});

test("formatProof rejects a vk whose nPublic isn't a non-negative integer", () => {
  for (const nPublic of ["1", 1.5, -1]) {
    throwsWith(
      () =>
        formatProof(VALID_SNARKJS_PROOF, VALID_PUBLIC_SIGNALS, undefined, {
          ...loadVk(),
          nPublic: nPublic as number
        }),
      SorobanZkErrorCode.INVALID_PUBLIC_INPUT,
      "vk.nPublic must be a non-negative integer"
    );
  }
});

test("formatProof accepts a vk with zero public inputs", () => {
  const { publicInputs } = formatProof(VALID_SNARKJS_PROOF, [], undefined, {
    ...loadVk(),
    nPublic: 0
  });
  assert.deepEqual(publicInputs, []);
});

test("formatProof encodes hex public signals the same as decimal ones", () => {
  const { publicInputs } = formatProof(VALID_SNARKJS_PROOF, ["0xff", "255"]);
  assert.equal(publicInputs[0].toString("hex"), "ff".padStart(64, "0"));
  assert.deepEqual(publicInputs[0], publicInputs[1]);
});

// --- formatVerifyingKey -----------------------------------------------------

test("formatVerifyingKey names the coordinate it rejects", () => {
  const vk = loadVk();
  const g2 = (row: number, col: number): string[][] => {
    const point = [
      ["1", "2"],
      ["3", "4"],
      ["1", "0"]
    ];
    point[row][col] = "bad";
    return point;
  };

  const cases: [Partial<Record<keyof VerificationKey, unknown>>, string][] = [
    [{ vk_alpha_1: ["bad", "2", "1"] }, "vk_alpha_1.x"],
    [{ vk_alpha_1: ["1", "bad", "1"] }, "vk_alpha_1.y"],
    [{ vk_beta_2: g2(0, 0) }, "vk_beta_2.x.c0"],
    [{ vk_beta_2: g2(0, 1) }, "vk_beta_2.x.c1"],
    [{ vk_gamma_2: g2(1, 0) }, "vk_gamma_2.y.c0"],
    [{ vk_delta_2: g2(1, 1) }, "vk_delta_2.y.c1"],
    [
      {
        IC: [
          ["1", "2", "1"],
          ["1", "bad", "1"]
        ]
      },
      "IC[1].y"
    ]
  ];

  for (const [override, label] of cases) {
    throwsWith(
      () => formatVerifyingKey({ ...vk, ...override } as VerificationKey),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      `${label} must be a decimal or hex string, got: "bad"`
    );
  }
});

test("formatVerifyingKey only accepts strings that are entirely decimal or hex", () => {
  const vk = loadVk();
  for (const value of ["12z", "z12", "0x12z", "z0x12", "0x", ""]) {
    throwsWith(
      () => formatVerifyingKey({ ...vk, vk_alpha_1: [value, "2", "1"] }),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      `vk_alpha_1.x must be a decimal or hex string, got: "${value}"`
    );
  }

  const encoded = formatVerifyingKey({ ...vk, vk_alpha_1: ["0xaF", "175", "1"] });
  assert.deepEqual(encoded.alpha.subarray(0, 32), encoded.alpha.subarray(32));
});

test("formatVerifyingKey rejects non-string coordinates and reports their type", () => {
  throwsWith(
    () => formatVerifyingKey({ ...loadVk(), vk_alpha_1: [7 as unknown as string, "2", "1"] }),
    SorobanZkErrorCode.INVALID_PROOF_FORMAT,
    "vk_alpha_1.x must be a decimal or hex string, got number: 7"
  );
});

test("formatVerifyingKey accepts the largest field element and rejects the modulus", () => {
  const vk = loadVk();
  const max = (FIELD_MODULUS - 1n).toString();
  const { alpha } = formatVerifyingKey({ ...vk, vk_alpha_1: [max, "0", "1"] });
  assert.equal(BigInt(`0x${alpha.subarray(0, 32).toString("hex")}`), FIELD_MODULUS - 1n);

  const modulus = FIELD_MODULUS.toString();
  throwsWith(
    () => formatVerifyingKey({ ...vk, vk_alpha_1: [modulus, "0", "1"] }),
    SorobanZkErrorCode.INVALID_PROOF_FORMAT,
    `vk_alpha_1.x is outside the BN254 field: ${modulus.slice(0, 64)}…`
  );
});

test("formatVerifyingKey shows a 64-character value whole and truncates a longer one", () => {
  const vk = loadVk();
  const at = "x".repeat(64);
  throwsWith(
    () => formatVerifyingKey({ ...vk, vk_alpha_1: [at, "2", "1"] }),
    SorobanZkErrorCode.INVALID_PROOF_FORMAT,
    `vk_alpha_1.x must be a decimal or hex string, got: "${at}"`
  );
  throwsWith(
    () => formatVerifyingKey({ ...vk, vk_alpha_1: [`${at}x`, "2", "1"] }),
    SorobanZkErrorCode.INVALID_PROOF_FORMAT,
    `vk_alpha_1.x must be a decimal or hex string, got: "${at}…"`
  );
});

test("formatVerifyingKey rejects a missing key and a wrong protocol", () => {
  for (const vk of [null, undefined, { ...loadVk(), protocol: "plonk" }]) {
    throwsWith(
      () => formatVerifyingKey(vk as VerificationKey),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      "Verifying key must be a Groth16 snarkjs verification key"
    );
  }
});

test("formatVerifyingKey rejects any point with fewer than two coordinates", () => {
  for (const field of ["vk_alpha_1", "vk_beta_2", "vk_gamma_2", "vk_delta_2"] as const) {
    const vk = loadVk();
    throwsWith(
      () => formatVerifyingKey({ ...vk, [field]: vk[field].slice(0, 1) }),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      "Verifying key is missing required Groth16 coordinates"
    );
  }
});

test("formatVerifyingKey accepts points that only carry x and y", () => {
  const vk = loadVk();
  const trimmed = {
    ...vk,
    vk_alpha_1: vk.vk_alpha_1.slice(0, 2),
    vk_beta_2: vk.vk_beta_2.slice(0, 2),
    vk_gamma_2: vk.vk_gamma_2.slice(0, 2),
    vk_delta_2: vk.vk_delta_2.slice(0, 2)
  };
  assert.deepEqual(formatVerifyingKey(trimmed), formatVerifyingKey(vk));
});

test("formatVerifyingKey rejects an IC that is empty or not an array", () => {
  for (const IC of [[], undefined, "nope"]) {
    throwsWith(
      () => formatVerifyingKey({ ...loadVk(), IC: IC as string[][] }),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      "Verifying key IC must be a non-empty array of G1 points"
    );
  }
});

// --- poseidon ---------------------------------------------------------------

test("poseidon matches circomlibjs for every supported input count", async () => {
  const reference = await buildPoseidonOpt();
  for (let count = 1; count <= 16; count += 1) {
    const inputs = Array.from({ length: count }, (_, i) => BigInt(i * 7919 + 3));
    assert.equal(
      poseidon(inputs),
      BigInt(reference.F.toString(reference(inputs))),
      `${count} input(s)`
    );
  }
});

test("poseidon reduces inputs into the field, including negative ones", () => {
  assert.equal(poseidon([FIELD_MODULUS + 5n]), poseidon([5n]));
  assert.equal(poseidon([-1n]), poseidon([FIELD_MODULUS - 1n]));
  assert.equal(poseidon([FIELD_MODULUS]), poseidon([0n]));
});

test("poseidon rejects unsupported input", () => {
  throwsWith(
    () => poseidon("12" as unknown as bigint[]),
    SorobanZkErrorCode.INVALID_PUBLIC_INPUT,
    "poseidon() expects an array of bigint inputs"
  );
  for (const count of [0, 17]) {
    throwsWith(
      () => poseidon(new Array<bigint>(count).fill(1n)),
      SorobanZkErrorCode.INVALID_PUBLIC_INPUT,
      "poseidon() supports between 1 and 16 inputs"
    );
  }
  throwsWith(
    () => poseidon([1 as unknown as bigint]),
    SorobanZkErrorCode.INVALID_PUBLIC_INPUT,
    "poseidon() inputs must be bigint values"
  );
});

// --- serializeProof / deserializeProof --------------------------------------

const SMALL_PROOF: SnarkjsProof = {
  protocol: "groth16",
  pi_a: ["1", "2", "3"],
  pi_b: [
    ["4", "5"],
    ["6", "7"],
    ["8", "9"]
  ],
  pi_c: ["10", "11", "12"]
};

test("serializeProof writes the documented byte layout", () => {
  const word = (n: number): string => n.toString(16).padStart(64, "0");
  const expected = "0001" + "00000002" + Array.from({ length: 14 }, (_, i) => word(i + 1)).join("");

  const bytes = serializeProof(SMALL_PROOF, ["13", "14"]);
  assert.equal(Buffer.from(bytes).toString("hex"), expected);
});

test("serializeProof rejects bad projective coordinates by name", () => {
  const withZ = (field: string, value: unknown): SnarkjsProof => {
    const proof = structuredClone(SMALL_PROOF);
    if (field === "pi_a[2]") proof.pi_a[2] = value as string;
    if (field === "pi_b[2][0]") proof.pi_b[2][0] = value as string;
    if (field === "pi_b[2][1]") proof.pi_b[2][1] = value as string;
    if (field === "pi_c[2]") proof.pi_c[2] = value as string;
    return proof;
  };

  for (const field of ["pi_a[2]", "pi_b[2][0]", "pi_b[2][1]", "pi_c[2]"]) {
    for (const value of [1, "1z", "z1", "0x", "0x1z", "z0x1"]) {
      throwsWith(
        () => serializeProof(withZ(field, value), []),
        SorobanZkErrorCode.INVALID_PROOF_FORMAT,
        `${field} must be a decimal or hex string`
      );
    }
    throwsWith(
      () => serializeProof(withZ(field, FIELD_MODULUS.toString()), []),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      `${field} exceeds the BN254 field size`
    );
  }

  const max = (FIELD_MODULUS - 1n).toString();
  assert.equal(deserializeProof(serializeProof(withZ("pi_a[2]", max), [])).proof.pi_a[2], max);
  assert.equal(deserializeProof(serializeProof(withZ("pi_c[2]", "0xaF"), [])).proof.pi_c[2], "175");
});

test("serializeProof rejects a proof missing any projective coordinate", () => {
  for (const field of ["pi_a", "pi_b", "pi_c"] as const) {
    const proof = { ...SMALL_PROOF, [field]: SMALL_PROOF[field].slice(0, 2) } as SnarkjsProof;
    throwsWith(
      () => serializeProof(proof, []),
      SorobanZkErrorCode.INVALID_PROOF_FORMAT,
      /^Proof is missing its projective z-coordinate/
    );
  }
});

test("deserializeProof reports what is wrong with a bad buffer", () => {
  throwsWith(
    () => deserializeProof(new Uint8Array(5)),
    SorobanZkErrorCode.CORRUPTED_SERIALIZED_PROOF,
    "Serialized proof is too short to contain a header: got 5 byte(s), need at least 6"
  );

  const headerOnly = Buffer.from("000100000000", "hex");
  throwsWith(
    () => deserializeProof(headerOnly),
    SorobanZkErrorCode.CORRUPTED_SERIALIZED_PROOF,
    "Serialized proof is corrupted: expected 390 byte(s) for 0 public signal(s), got 6"
  );

  const wrongVersion = Buffer.from(serializeProof(SMALL_PROOF, []));
  wrongVersion.writeUInt16BE(2, 0);
  throwsWith(
    () => deserializeProof(wrongVersion),
    SorobanZkErrorCode.SERIALIZED_PROOF_VERSION_MISMATCH,
    "Serialized proof format version 2 is not supported by this SDK (expected 1)"
  );
});

test("deserializeProof reads from the right place in a larger buffer", () => {
  const bytes = serializeProof(SMALL_PROOF, ["13"]);
  const backing = new Uint8Array(bytes.length + 20).fill(0xff);
  backing.set(bytes, 7);

  const result = deserializeProof(backing.subarray(7, 7 + bytes.length));
  assert.deepEqual(result, { proof: SMALL_PROOF, publicSignals: ["13"] });
});
