fn main(secret: Field, square: pub Field) {
    assert(secret * secret == square);
}
#[test]
fn hello() { main(3, 9); }
