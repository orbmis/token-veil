// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {LibPoseidon2Yul as P} from "./LibPoseidon2Yul.sol";
library Poseidon2 {
    function hash1(uint256 a) internal pure returns (uint256) { return P.hash_1(a); }
    function hash2(uint256 a, uint256 b) internal pure returns (uint256) { return P.hash_2(a,b); }
    function hash3(uint256 a, uint256 b, uint256 c) internal pure returns (uint256) { return P.hash_3(a,b,c); }
    function tagged1(uint256 d, uint256 a) internal pure returns (uint256) { return hash2(d,hash1(a)); }
    function tagged2(uint256 d, uint256 a, uint256 b) internal pure returns (uint256) { return hash2(d,hash2(a,b)); }
    function tagged3(uint256 d, uint256 a, uint256 b, uint256 c) internal pure returns (uint256) { return hash2(d,hash3(a,b,c)); }
}
