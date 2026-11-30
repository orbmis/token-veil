fn main(values: [Field; 3], arity: u32) -> pub Field {
    assert(arity >= 1 & arity <= 3);
    if arity == 1 { hashlib::hash([values[0]]) }
    else if arity == 2 { hashlib::hash([values[0], values[1]]) }
    else { hashlib::hash(values) }
}
