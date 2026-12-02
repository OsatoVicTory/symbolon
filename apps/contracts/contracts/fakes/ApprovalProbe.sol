// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ApprovalText} from "../approvals/ApprovalText.sol";
import {MlDsaCheck} from "../approvals/MlDsaCheck.sol";

/// @title ApprovalProbe
/// @notice Exposes MlDsaCheck and ApprovalText to tests; never deployed.
contract ApprovalProbe {
    function check(address signer, string calldata cosmosChainId, bytes calldata text, bytes calldata signature)
        external
        view
        returns (bytes32)
    {
        return MlDsaCheck.check(signer, cosmosChainId, text, signature);
    }

    function approvalText(ApprovalText.Approval calldata a) external pure returns (string memory) {
        return string(ApprovalText.approve(a));
    }
}
