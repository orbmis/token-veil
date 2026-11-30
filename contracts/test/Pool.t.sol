// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {DemoUSD} from "../src/DemoUSD.sol";
import {EligibilityRegistry} from "../src/EligibilityRegistry.sol";
import {ShieldedPool,IVerifier} from "../src/ShieldedPool.sol";
import {HonkVerifier} from "../src/TransactVerifier.sol";
interface VmPool {
 function readFileBinary(string calldata) external view returns(bytes memory);
 function prank(address) external;
 function expectRevert() external;
}
contract PoolFixture {
 VmPool constant vm=VmPool(address(uint160(uint256(keccak256("hevm cheat code")))));
 address constant ALICE=address(0xA11CE); address constant BOB=address(0xB0B); address constant RELAYER=address(0x1234);
 DemoUSD token; EligibilityRegistry registry; ShieldedPool pool;
 function setUp() public virtual {
  uint256 er=abi.decode(vm.readFileBinary("../circuits/transact/target/eligibility.bin"),(uint256));
  token=new DemoUSD(address(this)); registry=new EligibilityRegistry(address(this),er);
  pool=new ShieldedPool(token,registry,IVerifier(address(new HonkVerifier())));
  token.mint(ALICE,10000_000000); registry.update(er,ALICE,true); registry.update(er,BOB,true);
  vm.prank(ALICE); token.approve(address(pool),type(uint256).max);
 }
 function fixture(string memory name) internal view returns(ShieldedPool.Proof memory,ShieldedPool.ExtData memory) {
  return abi.decode(vm.readFileBinary(string.concat("../circuits/transact/target/",name,".bin")),(ShieldedPool.Proof,ShieldedPool.ExtData));
 }
 function execute(string memory name) internal {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture(name);
  vm.prank(e.extAmount>0?ALICE:RELAYER); pool.transact(p,e);
 }
}
contract PoolTest is PoolFixture {
 function testRealShieldTransferUnshield() public {
  execute("shield"); require(token.balanceOf(address(pool))==1000_000000);
  execute("transfer"); require(token.balanceOf(address(pool))==1000_000000);
  execute("unshield"); require(token.balanceOf(address(pool))==850_000000);
  require(token.balanceOf(BOB)==150_000000); require(pool.nextIndex()==6); require(pool.nullifierCount()==6);
 }
 function testExternalDataCannotBeRebound() public {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("shield");
  e.encOut0=hex"deadbeef"; p.publicInputs[3]=pool.extDataHash(e);
  vm.prank(ALICE); vm.expectRevert(); pool.transact(p,e);
 }
 function testNoNullifierAcceptedTwice() public { execute("shield"); vm.expectRevert(); execute("shield"); }
 function testFrozenKeyCannotSpend() public {
  execute("shield"); registry.update(registry.currentRoot()+1,ALICE,false);
  vm.expectRevert(); execute("transfer");
 }
 function testIneligibleWithdrawalRecipientReverts() public {
  execute("shield"); execute("transfer"); registry.update(registry.currentRoot(),BOB,false);
  vm.expectRevert(); execute("unshield");
 }
 function testUnauthorizedIssuer() public {
  vm.prank(ALICE); vm.expectRevert(); registry.update(1,BOB,false);
  vm.prank(ALICE); vm.expectRevert(); token.mint(ALICE,1);
 }
 function testDepositCannotUseRelayer() public {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("shield");
  vm.prank(RELAYER); vm.expectRevert(); pool.transact(p,e);
 }
 function testFuzzExternalDataBound(uint64 amount) public {
  if(amount==1000_000000) return;
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("shield"); e.extAmount=int256(uint256(amount));
  vm.prank(ALICE); vm.expectRevert(); pool.transact(p,e);
 }
 function testFuzzChangedPublicInputRejected(uint256 value) public {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("shield");
  if(value==p.publicInputs[6])return; p.publicInputs[6]=value;
  vm.prank(ALICE); vm.expectRevert(); pool.transact(p,e);
 }
}
contract PoolHandler is PoolFixture {
 uint256 public unspentValue;
 bool public replayAccepted;
 bool public shielded; bool public transferred; bool public withdrawn;
 constructor(){setUp();}
 function shield() external {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("shield"); vm.prank(ALICE);
  try pool.transact(p,e){ if(shielded)replayAccepted=true; shielded=true;unspentValue+=1000_000000;} catch{}
 }
 function transferPrivate() external {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("transfer");vm.prank(RELAYER);
  try pool.transact(p,e){if(transferred)replayAccepted=true;transferred=true;}catch{}
 }
 function unshield() external {
  (ShieldedPool.Proof memory p,ShieldedPool.ExtData memory e)=fixture("unshield");vm.prank(RELAYER);
  try pool.transact(p,e){if(withdrawn)replayAccepted=true;withdrawn=true;unspentValue-=150_000000;}catch{}
 }
 function freeze() external { registry.update(registry.currentRoot()+1,BOB,false); }
 function balance() external view returns(uint256){return token.balanceOf(address(pool));}
}
contract PoolInvariantTest {
 PoolHandler handler;
 function setUp() public { handler=new PoolHandler(); }
 struct FuzzSelector { address addr; bytes4[] selectors; }
 function targetSelectors() public view returns(FuzzSelector[] memory targets) {
  targets=new FuzzSelector[](1); bytes4[] memory selectors=new bytes4[](4);
  selectors[0]=PoolHandler.shield.selector; selectors[1]=PoolHandler.transferPrivate.selector;
  selectors[2]=PoolHandler.unshield.selector; selectors[3]=PoolHandler.freeze.selector;
  targets[0]=FuzzSelector(address(handler),selectors);
 }
 function targetContracts() public view returns(address[] memory list){list=new address[](1);list[0]=address(handler);}
 function invariantPoolBalanceEqualsUnspentNoteValues() public view {require(handler.balance()==handler.unspentValue(),"Conservation violated");}
 function invariantNoReplayAccepted() public view {require(!handler.replayAccepted(),"Replay accepted");}
}
