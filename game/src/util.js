// A one-line helper so two modules agree on how a pair of particles is keyed.
export function createConstraintKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}
