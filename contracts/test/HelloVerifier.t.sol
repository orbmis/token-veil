// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {HonkVerifier} from "../src/HelloVerifier.sol";
interface Vm {
    function readFileBinary(string calldata) external view returns (bytes memory);
}
contract HelloVerifierTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    function testRealNodeProof() public {
        HonkVerifier verifier = new HonkVerifier();
        bytes memory proof = vm.readFileBinary("../circuits/hello/target/proof.bin");
        bytes32[] memory inputs = new bytes32[](1);
        inputs[0] = bytes32(uint256(9));
        require(verifier.verify(proof, inputs), "real Node proof rejected");
        inputs[0] = bytes32(uint256(10));
        (bool success, bytes memory result) = address(verifier).staticcall(abi.encodeCall(verifier.verify, (proof, inputs)));
        require(!success || !abi.decode(result, (bool)), "tampered public input accepted");
    }
}
