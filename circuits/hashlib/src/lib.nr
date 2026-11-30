// Fixed-length Noir/Barretenberg sponge for payloads of 1-3 fields.
pub fn hash<let N: u32>(input: [Field; N]) -> Field {
    assert(N > 0 & N <= 3);
    let mut state = [0; 4];
    for i in 0..N { state[i] = input[i]; }
    state[3] = (N as Field) * 18446744073709551616;
    std::hash::poseidon2_permutation(state, 4)[0]
}
// Domain separation is a nested hash so every invocation has <=3 fields.
pub fn tagged<let N: u32>(domain: Field, input: [Field; N]) -> Field {
    hash([domain, hash(input)])
}
