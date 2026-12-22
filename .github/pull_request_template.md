## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Circuit change
- [ ] Contract change
- [ ] Docs
- [ ] Infra / CI

## Summary

<!-- What does this change, and why? -->

## Storage Impact

<!-- Required if this adds or grows contract storage: which keys, which storage
type, how many entries, and why. Otherwise write "None". -->

## Checklist

- [ ] Tests added or updated for this change
- [ ] `npm run lint` passes (`sdk/`, `demo/` — whichever this PR touches)
- [ ] `cargo test` passes (`contracts/verifier/`, `contracts/registry/` — whichever this PR touches)
- [ ] `contracts/verifier/storage-baseline.json` updated and explained above, if contract storage grew
- [ ] Docs updated, if behavior changed
- [ ] `docs/proof-format.md` updated, if proof byte encoding changed

## Related Issues

Closes #
