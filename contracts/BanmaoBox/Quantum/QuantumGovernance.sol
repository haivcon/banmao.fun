// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IRendererReset { function resetRendererProposal() external; }
contract QuantumGovernance {
    IRendererReset private immutable collection=IRendererReset(msg.sender);
    address public admin;
    address public pendingAdmin;
    uint256 public adminReadyAt;
    bool public feesFrozen;
    uint256 public freezeReadyAt;
    event AdminProposed(address indexed candidate,uint256 readyAt);
    event AdminChanged(address indexed admin);
    event FeeFreezeScheduled(uint256 readyAt);
    event FeesFrozen();
    constructor(address initialAdmin) {
        require(initialAdmin!=address(0) && initialAdmin!=msg.sender && initialAdmin!=address(this));
        admin=initialAdmin;
    }
    function proposeAdmin(address candidate) external onlyFeeAdmin {
        require(candidate!=address(0) && candidate!=admin && candidate!=address(this));
        pendingAdmin=candidate;
        adminReadyAt=block.timestamp+FEE_DELAY;
        emit AdminProposed(candidate,adminReadyAt);
    }
    function cancelAdminTransfer() external onlyFeeAdmin {
        delete pendingAdmin;
        delete adminReadyAt;
        emit AdminProposed(address(0),0);
    }
    function acceptAdmin() external {
        require(msg.sender==pendingAdmin && block.timestamp>=adminReadyAt);
        collection.resetRendererProposal();
        admin=msg.sender;
        delete pendingAdmin;
        delete adminReadyAt;
        if(feeReadyAt!=0 || freezeReadyAt!=0) cancelFeeUpdate();
        emit AdminChanged(admin);
    }
    function scheduleFeeFreeze() external onlyFeeAdmin {
        require(!feesFrozen && feeReadyAt==0 && freezeReadyAt==0);
        freezeReadyAt=block.timestamp+FEE_DELAY;
        emit FeeFreezeScheduled(freezeReadyAt);
    }
    function freezeFees() external onlyFeeAdmin {
        require(freezeReadyAt!=0 && block.timestamp>=freezeReadyAt);
        feesFrozen=true;
        delete freezeReadyAt;
        emit FeesFrozen();
    }
    function price(uint256 index) external view returns(uint256){return fees[index];}
    function feeCaps() public pure returns(uint128[9] memory){
        return [uint128(0.1 ether),0.2 ether,3 ether,10 ether,15 ether,20 ether,50 ether,200 ether,1000 ether];
    }
    uint128[9] private fees = [uint128(0.001 ether),0.002 ether,0.3 ether,1 ether,
        1.5 ether,2 ether,5 ether,20 ether,100 ether];
    uint128[9] private proposedFees;
    uint256 public feeReadyAt;
    uint256 public constant FEE_DELAY = 48 hours;

    event FeesScheduled(uint128[9] amounts,uint256 readyAt);
    event FeesCancelled();
    event FeesUpdated(uint128[9] amounts);



    modifier onlyFeeAdmin() {
        require(msg.sender == admin,"Admin only");
        _;
    }

    function feeSchedule() external view returns(uint128[9] memory current,uint128[9] memory pending) {
        return (fees,proposedFees);
    }

    function scheduleFeeUpdate(uint128[9] calldata amounts) external onlyFeeAdmin {
        require(feeReadyAt == 0,"Update pending");
        require(!feesFrozen && freezeReadyAt==0);
        uint128[9] memory limits=feeCaps();
        for(uint256 i;i<9;++i)require(amounts[i]<=limits[i],"Fee cap");
        proposedFees = amounts;
        feeReadyAt = block.timestamp + FEE_DELAY;
        emit FeesScheduled(amounts,feeReadyAt);
    }

    function cancelFeeUpdate() public onlyFeeAdmin {
        require(feeReadyAt != 0 || freezeReadyAt!=0,"No update");
        delete freezeReadyAt;
        delete proposedFees;
        delete feeReadyAt;
        emit FeesCancelled();
    }

    function executeFeeUpdate() external onlyFeeAdmin {
        require(feeReadyAt != 0 && block.timestamp >= feeReadyAt,"Not ready");
        fees = proposedFees;
        delete proposedFees;
        delete feeReadyAt;
        emit FeesUpdated(fees);
    }

}
