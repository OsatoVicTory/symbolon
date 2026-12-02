// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ApprovalText
/// @notice Builds the exact text a guardian signs to approve a recovery:
///         lowercase hex, decimal numbers, fields joined with "|".
library ApprovalText {
    bytes16 private constant HEX = "0123456789abcdef";

    function hexAddress(address account) internal pure returns (bytes memory) {
        return _hex(uint256(uint160(account)), 20);
    }

    function hexBytes32(bytes32 value) internal pure returns (bytes memory) {
        return _hex(uint256(value), 32);
    }

    function decimal(uint256 value) internal pure returns (bytes memory out) {
        if (value == 0) return "0";
        uint256 digits;
        for (uint256 v = value; v != 0; v /= 10) digits++;
        out = new bytes(digits);
        for (uint256 i = digits; i > 0; i--) {
            out[i - 1] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
    }

    struct Approval {
        uint256 chainId;
        address registry;
        address guardian;
        uint256 backupId;
        uint256 requestId;
        bytes32 recoveryKeyHash;
        bytes32 resealedHash;
        uint256 nonce;
        uint256 expiry;
    }

    /// @notice `symbolon-v1|approve|<chainId>|<registry>|<guardian>|<backupId>|<requestId>|
    ///         <recoveryKeyHash>|<resealedHash>|<nonce>|<expiry>`
    function approve(Approval memory a) internal pure returns (bytes memory) {
        bytes memory head = bytes.concat(
            "symbolon-v1|approve|",
            decimal(a.chainId),
            "|",
            hexAddress(a.registry),
            "|",
            hexAddress(a.guardian),
            "|",
            decimal(a.backupId),
            "|",
            decimal(a.requestId),
            "|"
        );
        return bytes.concat(
            head,
            hexBytes32(a.recoveryKeyHash),
            "|",
            hexBytes32(a.resealedHash),
            "|",
            decimal(a.nonce),
            "|",
            decimal(a.expiry)
        );
    }

    function _hex(uint256 value, uint256 byteLength) private pure returns (bytes memory out) {
        uint256 digits = byteLength * 2;
        out = new bytes(digits + 2);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = digits + 1; i > 1; i--) {
            out[i] = HEX[value & 0xf];
            value >>= 4;
        }
    }
}
