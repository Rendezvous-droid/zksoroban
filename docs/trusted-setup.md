# Running a Trusted Setup

> **Do not use the setup files in this repository in production.** Everything
> under `circuits/*/setup/` was made for Testnet, without a ceremony. Whoever
> generated those files could have kept the secret behind them, and that secret
> is enough to create fake proofs. Run your own ceremony before real value
> depends on a circuit.

This guide covers a full Groth16 setup with snarkjs, from the first file to a checked verification key. It uses `circuits/poseidon_preimage` as the example. The commands were run with snarkjs 0.7.6 and circom 2.2.3, and the output shown is from those runs, except for the long check in [Option A](#option-a-use-an-existing-ceremony-recommended), where it is the success message snarkjs prints for any valid file. Your hashes will differ, because each contribution is random.

New terms are explained in the [ZK primer](zk-primer.md).

## What is a Trusted Setup

Groth16 needs a proving key and a verification key for each circuit. Creating them takes secret random numbers, often called toxic waste. Anyone who knows those numbers can produce a proof for a false statement, and the contract will accept it. Nothing on-chain would look wrong.

A ceremony is how you create the keys without having to trust one person. Several people take turns, and each one mixes in their own secret and then destroys it. To fake proofs, an attacker would need the secret from **every** participant. One honest person who really deletes theirs is enough to keep the result safe.

A leaked setup breaks soundness, meaning false proofs can pass. It doesn't reveal the private inputs of proofs that were made honestly.

There are two phases:

| Phase | Depends on your circuit? | Reusable? | File |
|---|---|---|---|
| 1. Powers of Tau | No, only on its size | Yes, by any circuit that fits | `.ptau` |
| 2. Circuit-specific | Yes | No, redo it whenever the circuit changes | `.zkey` |

Large public ceremonies already exist for phase 1, so most projects only run phase 2 themselves:

- [Perpetual Powers of Tau](https://github.com/privacy-ethereum/perpetualpowersoftau), open to new contributors and used by many projects
- [Hermez](https://github.com/hermeznetwork/phase2ceremony_4), which ran its phase 2 in public on top of Perpetual Powers of Tau
- [Zcash](https://z.cash/technology/paramgen/), the best-known early ceremonies, with [public attestations](https://github.com/ZcashFoundation/powersoftau-attestations) from the participants. These used a different curve, so read them for how to run a ceremony. The files won't work here.

## Before You Start

Work in an empty folder outside the repo, so test files don't get committed. From the repository root:

```bash
npm install
export REPO="$PWD"
mkdir -p ~/zk-ceremony && cd ~/zk-ceremony
cp "$REPO/circuits/poseidon_preimage/circuit.circom" .
cp "$REPO/circuits/poseidon_preimage/input_example.json" .
alias snarkjs="node $REPO/node_modules/snarkjs/build/cli.cjs"
```

Compile the circuit and check its size:

```bash
circom circuit.circom --r1cs --wasm --sym -l "$REPO/node_modules"
snarkjs r1cs info circuit.r1cs
```

```text
[INFO]  snarkJS: Curve: bn-128
[INFO]  snarkJS: # of Wires: 417
[INFO]  snarkJS: # of Constraints: 415
[INFO]  snarkJS: # of Private Inputs: 1
[INFO]  snarkJS: # of Public Inputs: 1
[INFO]  snarkJS: # of Labels: 583
[INFO]  snarkJS: # of Outputs: 0
```

A `.ptau` file of power `n` covers up to 2^n constraints. Power 10 (1,024) is comfortable for 415. Agree on the exact circuit source and circom version now. Any change to the compiled circuit later means starting phase 2 again.

## Powers of Tau

### Option A: use an existing ceremony (recommended)

The Perpetual Powers of Tau project publishes files that are ready for phase 2, listed in [its README](https://github.com/privacy-ethereum/perpetualpowersoftau#prepared-and-truncated-files). This is the power 10 one, from round 80 of the ceremony:

```bash
curl -fLO https://pse-trusted-setup-ppot.s3.eu-central-1.amazonaws.com/pot28_0080/ppot_0080_10.ptau
snarkjs powersoftau verify ppot_0080_10.ptau
```

If the file is valid, the output ends with:

```text
[INFO]  snarkJS: Powers of Tau Ok!
```

Verification checks all the contributions one by one, and repeats the random beacon at the end, which is 2^31 hash steps for this file. Expect it to take hours in snarkjs, whatever the file size. Don't skip it for a production setup. If you use this option, use `ppot_0080_10.ptau` wherever the rest of this guide says `pot10_final.ptau`, and go straight to [Circuit-Specific Setup](#circuit-specific-setup).

### Option B: run your own

This is useful for practice, or if you can't rely on an outside ceremony. The coordinator creates the first file:

```bash
snarkjs powersoftau new bn128 10 pot10_0000.ptau
```

```text
[INFO]  snarkJS: First Contribution Hash:
		95f0b449 9e50f8da 383b0d74 c174c169
		...
```

Then each person takes a turn on the previous person's output. snarkjs asks for some random text, and mixes it with randomness from the operating system:

```bash
snarkjs powersoftau contribute pot10_0000.ptau pot10_0001.ptau --name="Alice"
snarkjs powersoftau contribute pot10_0001.ptau pot10_0002.ptau --name="Bob"
```

```text
Enter a random text. (Entropy):
[INFO]  snarkJS: Contribution Response Hash imported:
		b4eb4752 a80da9b7 b602f3ef 6211fc16
		...
```

Close the phase with a random beacon (see [Finalisation](#finalisation) for how to choose one), then prepare the file for phase 2 and check it:

```bash
snarkjs powersoftau beacon pot10_0002.ptau pot10_beacon.ptau 0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20 10 -n="Final beacon"
snarkjs powersoftau prepare phase2 pot10_beacon.ptau pot10_final.ptau
snarkjs powersoftau verify pot10_final.ptau
```

`prepare phase2` prints nothing when it succeeds. `verify` lists every contribution, newest first, and ends with:

```text
[INFO]  snarkJS: Powers of Tau Ok!
```

## Circuit-Specific Setup

The coordinator creates the first `.zkey` from the compiled circuit and the phase 1 file:

```bash
snarkjs groth16 setup circuit.r1cs pot10_final.ptau circuit_0000.zkey
```

```text
[INFO]  snarkJS: Reading r1cs
[INFO]  snarkJS: Reading tauG1
[INFO]  snarkJS: Reading tauG2
[INFO]  snarkJS: Reading alphatauG1
[INFO]  snarkJS: Reading betatauG1
[INFO]  snarkJS: Circuit hash:
		5e12faf9 dd7d94d0 e727d702 ea21cc80
		01f4ca00 79423e0e b01fe5cc 867fb2f3
		2292bc9a daca4eaf 9b3e4971 742a2ff1
		62067a5c b11f3543 19a18e7f faf84dca
```

Publish the circuit hash together with the source, the circom version and the `.ptau` file you used. With the same inputs everyone should get the same hash, and that is how participants know they are working on the right circuit.

**`circuit_0000.zkey` has no contributions, so it is not safe to use.** It looks and works like a finished key, which makes it an easy mistake.

## Ceremony Participation

### If you are contributing

1. Get the latest `.zkey` from the coordinator, along with `circuit.r1cs` (or build it yourself, which is better) and the `.ptau` file.
2. Check what you were given before adding to it:

   ```bash
   snarkjs zkey verify circuit.r1cs pot10_final.ptau circuit_0000.zkey
   ```

   It should end with `ZKey Ok!`.

3. Add your contribution, typing random text when asked:

   ```bash
   snarkjs zkey contribute circuit_0000.zkey circuit_0001.zkey --name="Alice"
   ```

   ```text
   Enter a random text. (Entropy):
   [INFO]  snarkJS: Circuit Hash:
   		5e12faf9 dd7d94d0 e727d702 ea21cc80
   		...
   [INFO]  snarkJS: Contribution Hash:
   		2bfa62c7 400a61d7 6240cb9f 1cd5326c
   		...
   ```

4. Send `circuit_0001.zkey` back, and post your **contribution hash** somewhere public that you control. That is how you can later prove your contribution was kept.
5. Destroy your randomness. Use a computer you can wipe or a live system that keeps nothing, and restart it afterwards.

Type the random text at the prompt. snarkjs also accepts it as `-e="..."`, but that leaves it in your shell history.

The next person does the same with your output:

```bash
snarkjs zkey contribute circuit_0001.zkey circuit_0002.zkey --name="Bob"
```

### If you are coordinating

- Pick people who don't work for the same organisation and wouldn't plausibly cooperate to cheat.
- Go strictly one at a time. Two people who start from the same file create two branches, and one of them has to be dropped.
- Verify each file as it comes back, before passing it on.
- Keep every intermediate file and publish them all at the end.
- Announce the beacon before the last contribution arrives.

### Joining an existing ceremony

Phase 1 is where outside help is usually welcome. Perpetual Powers of Tau explains how to take part in [its README](https://github.com/privacy-ethereum/perpetualpowersoftau). Follow their process, since they may use different software from the snarkjs commands above.

## Finalisation

The last step applies a random beacon: a public value nobody could have known or influenced while people were still contributing. It stops the last contributor from trying many contributions and keeping one they like.

Choose the source **in advance** and announce it, for example "the hash of the first Bitcoin block mined after 12:00 UTC on 1 March" or a specific future round of [drand](https://drand.love). The value below is a placeholder. Never use it for a real ceremony.

```bash
snarkjs zkey beacon circuit_0002.zkey circuit_final.zkey 0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20 10 -n="Final beacon"
```

```text
[INFO]  snarkJS: Contribution Hash:
		ecf15382 b4201887 93d78fd9 0da2b34a
		...
```

The `10` means the value is hashed 2^10 times.

Export the verification key:

```bash
snarkjs zkey export verificationkey circuit_final.zkey verification_key.json
```

```text
[INFO]  snarkJS: EXPORT VERIFICATION KEY STARTED
[INFO]  snarkJS: > Detected protocol: groth16
[INFO]  snarkJS: EXPORT VERIFICATION KEY FINISHED
```

## Verifying the Result

Anyone should be able to do this from the published files, and at least one person who didn't take part should.

**1. The final key matches the circuit and phase 1 file.** Compile `circuit.r1cs` yourself from the published source first.

```bash
snarkjs zkey verify circuit.r1cs pot10_final.ptau circuit_final.zkey
```

```text
[INFO]  snarkJS: contribution #3 Final beacon:
		ecf15382 b4201887 93d78fd9 0da2b34a
		...
[INFO]  snarkJS: Beacon generator: 0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20
[INFO]  snarkJS: Beacon iterations Exp: 10
[INFO]  snarkJS: -------------------------
[INFO]  snarkJS: contribution #2 Bob:
		978e3c79 e02820ed 2089aad5 9c162cc3
		...
[INFO]  snarkJS: -------------------------
[INFO]  snarkJS: contribution #1 Alice:
		2bfa62c7 400a61d7 6240cb9f 1cd5326c
		...
[INFO]  snarkJS: -------------------------
[INFO]  snarkJS: ZKey Ok!
```

Compare each contribution hash with the one that person posted, and the beacon with the value that was announced. `ZKey Ok!` alone doesn't tell you *who* contributed.

If the circuit or the phase 1 file isn't the right one, it fails and exits with an error:

```text
[ERROR] snarkJS: INVALID:  Different circuit parameters
```

**2. The verification key came from that key.** Export it again and compare:

```bash
snarkjs zkey export verificationkey circuit_final.zkey check.json
cmp verification_key.json check.json && echo same
```

```text
[INFO]  snarkJS: EXPORT VERIFICATION KEY STARTED
[INFO]  snarkJS: > Detected protocol: groth16
[INFO]  snarkJS: EXPORT VERIFICATION KEY FINISHED
same
```

**3. The keys work together.** Make a proof and check it:

```bash
snarkjs groth16 fullprove input_example.json circuit_js/circuit.wasm circuit_final.zkey proof.json public.json
snarkjs groth16 verify verification_key.json public.json proof.json
```

```text
[INFO]  snarkJS: OK!
```

**4. The old Testnet key no longer accepts your proofs.** This should fail:

```bash
snarkjs groth16 verify "$REPO/circuits/poseidon_preimage/setup/verification_key.json" public.json proof.json
```

```text
[ERROR] snarkJS: Invalid proof
```

**5. The contract has the new key.** The verification key is given to `contracts/verifier` when it is deployed, or registered in `contracts/registry`. [multi-circuit.md](multi-circuit.md) shows how to convert `verification_key.json` for the contract. After deploying, read the key back and compare it with yours.

## Checklist

- [ ] Circuit source, circom version and circuit hash were published before phase 2 started
- [ ] The phase 1 file passed `powersoftau verify`
- [ ] Several independent people contributed, and each posted their contribution hash
- [ ] Every contributor confirmed they destroyed their randomness
- [ ] The beacon source was announced in advance, and the value matches it
- [ ] `zkey verify` passes on a circuit compiled independently from source
- [ ] The deployed verification key was exported from the final `.zkey`
- [ ] All intermediate files are published
- [ ] No file from this repo's `setup/` folders is used anywhere in production
