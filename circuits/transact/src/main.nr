use hashlib::tagged;
struct Input {
    amount: u64, sk: Field, blinding: Field, leaf_index: u32,
    merkle_path: [Field; 16], eligibility_index: u32, eligibility_path: [Field; 10],
}
struct Output {
    amount: u64, pk: Field, blinding: Field,
    eligibility_index: u32, eligibility_path: [Field; 10],
}
fn root<let N: u32>(leaf: Field, index: u32, path: [Field; N], domain: Field) -> Field {
    assert(index < (1 << N));
    let mut node = leaf;
    for level in 0..N {
        node = if ((index >> level) & 1) == 0 {
            tagged(domain, [node, path[level]])
        } else { tagged(domain, [path[level], node]) };
    }
    node
}
fn cm(amount: u64, pk: Field, blinding: Field) -> Field { tagged(2, [amount as Field, pk, blinding]) }
fn nf(input: Input) -> Field {
    tagged(3, [cm(input.amount, tagged(1,[input.sk]), input.blinding), input.leaf_index as Field, input.sk])
}
fn main(
    commitment_root: pub Field, eligibility_root: pub Field,
    public_amount: pub Field, ext_data_hash: pub Field,
    nullifiers: pub [Field; 2], commitments_out: pub [Field; 2],
    inputs: [Input; 2], outputs: [Output; 2],
) {
    // Section 6.1: amounts have u64 types, enforcing all range checks.
    for i in 0..2 {
        let input = inputs[i];
        let pk = tagged(1, [input.sk]);
        // Section 6.2: only nonzero notes require commitment membership.
        if input.amount > 0 {
            // Section 6.5: zero denotes empty/frozen, never an eligible owner.
            assert(pk != 0);
            assert(root(cm(input.amount,pk,input.blinding), input.leaf_index, input.merkle_path,4) == commitment_root);
            // Section 6.5: prove spending key is currently eligible.
            assert(root(pk,input.eligibility_index,input.eligibility_path,5) == eligibility_root);
        }
        // Section 6.3: dummy nullifiers are also constrained and distinct.
        assert(nullifiers[i] == nf(input));
        // Section 6.4: bind every output, including dummies.
        assert(commitments_out[i] == cm(outputs[i].amount,outputs[i].pk,outputs[i].blinding));
        // Section 6.5: nonzero recipients must be eligible.
        if outputs[i].amount > 0 {
            assert(outputs[i].pk != 0);
            assert(root(outputs[i].pk,outputs[i].eligibility_index,outputs[i].eligibility_path,5) == eligibility_root);
        }
    }
    assert(nullifiers[0] != nullifiers[1]);
    // Section 6.6: sum in Field to avoid u64 addition overflow. Negative public
    // amounts are field encodings; the pool binds them to a bounded signed value.
    assert((inputs[0].amount as Field) + (inputs[1].amount as Field) + public_amount ==
           (outputs[0].amount as Field) + (outputs[1].amount as Field));
    // Section 6.7: ext_data_hash is bound as a public input by the verifier.
    let _ = ext_data_hash;
}
fn fixtures() -> (Field, Field, [Input;2], [Output;2]) {
    let alice = tagged(1,[11]);
    let bob = tagged(1,[22]);
    let mut zeros = [0;16];
    zeros[0] = tagged(6,[0]);
    for i in 1..16 { zeros[i] = tagged(4,[zeros[i-1],zeros[i-1]]); }
    let mut ep = [0;10];
    for i in 1..10 { ep[i] = tagged(5,[ep[i-1],ep[i-1]]); }
    let mut ap = ep;
    let mut bp = ep;
    ap[0] = bob;
    bp[0] = alice;
    let er = root(alice,0,ap,5);
    let real = Input { amount:100, sk:11, blinding:33, leaf_index:0, merkle_path:zeros, eligibility_index:0, eligibility_path:ap };
    let dummy = Input { amount:0, sk:44, blinding:55, leaf_index:0, merkle_path:zeros, eligibility_index:0, eligibility_path:ep };
    let out_a = Output {amount:60,pk:alice,blinding:66,eligibility_index:0,eligibility_path:ap};
    let out_b = Output {amount:40,pk:bob,blinding:77,eligibility_index:1,eligibility_path:bp};
    (root(cm(100,alice,33),0,zeros,4), er, [real,dummy], [out_a,out_b])
}
fn run(cr:Field, er:Field, pa:Field, ins:[Input;2], outs:[Output;2]) {
    main(cr,er,pa,123,[nf(ins[0]),nf(ins[1])],
         [cm(outs[0].amount,outs[0].pk,outs[0].blinding),cm(outs[1].amount,outs[1].pk,outs[1].blinding)],ins,outs);
}
#[test]
fn valid_transfer() { let (cr,er,ins,outs)=fixtures(); run(cr,er,0,ins,outs); }
#[test(should_fail)]
fn double_spend_attempt() { let (cr,er,ins,mut outs)=fixtures(); outs[0].amount=160; run(cr,er,0,[ins[0],ins[0]],outs); }
#[test(should_fail)]
fn ineligible_recipient() { let (cr,er,ins,mut outs)=fixtures(); outs[1].pk=tagged(1,[99]); run(cr,er,0,ins,outs); }
#[test(should_fail)]
fn frozen_sender() {
    let (cr,_,ins,outs)=fixtures();
    let frozen_root = root(0,0,ins[0].eligibility_path,5);
    run(cr,frozen_root,0,ins,outs);
}
#[test(should_fail)]
fn value_inflation() { let (cr,er,ins,mut outs)=fixtures(); outs[0].amount=61; run(cr,er,0,ins,outs); }
#[test(should_fail)]
fn wrong_root() { let (cr,er,ins,outs)=fixtures(); run(cr+1,er,0,ins,outs); }
#[test]
fn valid_shield() { let (cr,er,ins,outs)=fixtures(); let mut dummy=ins[0]; dummy.amount=0; run(cr,er,100,[dummy,ins[1]],outs); }
#[test]
fn valid_unshield() { let (cr,er,ins,mut outs)=fixtures(); outs[0].amount=10; run(cr,er,-50,ins,outs); }
#[test(should_fail)]
fn wrong_nullifier() {
    let (cr,er,ins,outs)=fixtures();
    main(cr,er,0,123,[1,nf(ins[1])],[cm(60,outs[0].pk,66),cm(40,outs[1].pk,77)],ins,outs);
}
#[test(should_fail)]
fn empty_eligibility_leaf_is_not_an_owner() {
    let (cr,er,ins,mut outs)=fixtures();
    let mut empty_path = [0;10];
    for i in 1..10 { empty_path[i]=tagged(5,[empty_path[i-1],empty_path[i-1]]); }
    empty_path[1]=tagged(5,[outs[0].pk,outs[1].pk]);
    outs[1].pk=0;
    outs[1].eligibility_index=2;
    outs[1].eligibility_path=empty_path;
    run(cr,er,0,ins,outs);
}
