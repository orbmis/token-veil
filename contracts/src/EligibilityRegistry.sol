// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
interface IEligibilityOracle {
    function isEligibleAddress(address who) external view returns (bool);
    function currentRoot() external view returns (uint256);
}
contract EligibilityRegistry is IEligibilityOracle {
    address public immutable issuer;
    uint256 private root;
    mapping(address => bool) public isEligibleAddress;
    event EligibilityRootUpdated(uint256 root);
    event AddressEligibilityUpdated(address indexed who, bool eligible);
    constructor(address owner, uint256 initialRoot) { issuer=owner; root=initialRoot; }
    modifier onlyIssuer() { require(msg.sender==issuer,"Only issuer"); _; }
    function currentRoot() external view returns(uint256) { return root; }
    function update(uint256 newRoot, address who, bool eligible) external onlyIssuer {
        require(newRoot < 21888242871839275222246405745257275088548364400416034343698204186575808495617,"Invalid field");
        root=newRoot; isEligibleAddress[who]=eligible;
        emit EligibilityRootUpdated(newRoot); emit AddressEligibilityUpdated(who,eligible);
    }
}
