// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
contract DemoUSD is ERC20 {
    address public immutable owner;
    constructor(address issuer) ERC20("Demo USD","dUSD") { owner=issuer; }
    function decimals() public pure override returns(uint8) { return 6; }
    function mint(address to, uint256 value) external { require(msg.sender==owner,"Only issuer"); _mint(to,value); }
}
