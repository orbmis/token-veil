// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IEligibilityOracle} from "./EligibilityRegistry.sol";
import {Poseidon2 as H} from "./Poseidon2.sol";
interface IVerifier { function verify(bytes calldata,bytes32[] calldata) external view returns(bool); }
contract ShieldedPool {
    using SafeERC20 for IERC20;
    uint256 public constant FIELD=21888242871839275222246405745257275088548364400416034343698204186575808495617;
    uint256 public constant DEPTH=16;
    IERC20 public immutable token;
    IEligibilityOracle public immutable eligibility;
    IVerifier public immutable verifier;
    struct Proof { bytes data; uint256[8] publicInputs; }
    struct ExtData { address recipient; int256 extAmount; address relayer; uint256 fee; bytes encOut0; bytes encOut1; bytes encAuditor0; bytes encAuditor1; }
    uint256[64] public roots;
    uint256[16] public zeros;
    uint256[16] private filled;
    uint256 public rootCursor;
    uint256 public nextIndex;
    uint256 public nullifierCount;
    mapping(uint256=>bool) public spent;
    bool private entered;
    event NewCommitment(uint256 indexed cm,uint256 index,bytes encOut,bytes encAuditor);
    event NewNullifier(uint256 indexed nf);
    constructor(IERC20 asset,IEligibilityOracle oracle,IVerifier proofVerifier) {
        token=asset; eligibility=oracle; verifier=proofVerifier;
        uint256 z=H.tagged1(6,0);
        for(uint256 i;i<DEPTH;i++) { zeros[i]=z; filled[i]=z; z=H.tagged2(4,z,z); }
        roots[0]=z;
    }
    function currentRoot() external view returns(uint256) { return roots[rootCursor]; }
    function isKnownRoot(uint256 r) public view returns(bool) {
        if(r==0) return false;
        for(uint256 i;i<64;i++) if(roots[i]==r) return true;
        return false;
    }
    function extDataHash(ExtData calldata ext) public pure returns(uint256) { return uint256(keccak256(abi.encode(ext))) % FIELD; }
    function transact(Proof calldata proof,ExtData calldata ext) external {
        require(!entered,"Reentrant call"); entered=true;
        uint256[8] calldata p=proof.publicInputs;
        for(uint256 i;i<8;i++) require(p[i]<FIELD,"Invalid field");
        require(ext.fee==0,"Fees disabled");
        require(ext.extAmount>=-int256(uint256(type(uint64).max)) && ext.extAmount<=int256(uint256(type(uint64).max)),"Amount out of range");
        require(isKnownRoot(p[0]),"Unknown commitment root");
        require(p[1]==eligibility.currentRoot(),"Eligibility changed: refresh proof");
        require(p[4]!=p[5] && !spent[p[4]] && !spent[p[5]],"Note already spent");
        require(p[3]==extDataHash(ext),"External data changed");
        uint256 publicAmount=ext.extAmount<0 ? FIELD-uint256(-ext.extAmount) : uint256(ext.extAmount);
        require(p[2]==publicAmount,"Public amount mismatch");
        if(ext.extAmount>0) { require(eligibility.isEligibleAddress(msg.sender),"Depositor is not eligible"); require(ext.relayer==address(0),"Deposit from own wallet only"); }
        else { require(ext.relayer==msg.sender,"Wrong relayer"); }
        if(ext.extAmount<0) require(eligibility.isEligibleAddress(ext.recipient),"Withdrawal recipient is not eligible");
        bytes32[] memory pis=new bytes32[](8);
        for(uint256 i;i<8;i++) pis[i]=bytes32(p[i]);
        require(verifier.verify(proof.data,pis),"Invalid proof");
        spent[p[4]]=true; spent[p[5]]=true; nullifierCount+=2;
        emit NewNullifier(p[4]); emit NewNullifier(p[5]);
        _insert(p[6],ext.encOut0,ext.encAuditor0); _insert(p[7],ext.encOut1,ext.encAuditor1);
        if(ext.extAmount>0) token.safeTransferFrom(msg.sender,address(this),uint256(ext.extAmount));
        if(ext.extAmount<0) token.safeTransfer(ext.recipient,uint256(-ext.extAmount));
        entered=false;
    }
    function _insert(uint256 cm,bytes calldata enc,bytes calldata aud) private {
        uint256 index=nextIndex++;
        require(index<1<<DEPTH,"Commitment tree is full");
        uint256 cur=cm; uint256 position=index;
        for(uint256 level;level<DEPTH;level++) {
            if(position%2==0) { filled[level]=cur; cur=H.tagged2(4,cur,zeros[level]); }
            else cur=H.tagged2(4,filled[level],cur);
            position/=2;
        }
        rootCursor=(rootCursor+1)%64; roots[rootCursor]=cur;
        emit NewCommitment(cm,index,enc,aud);
    }
}
