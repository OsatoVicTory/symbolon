// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ApprovalText} from "../approvals/ApprovalText.sol";
import {MlDsaCheck} from "../approvals/MlDsaCheck.sol";

/// @title BackupRegistry
/// @notice Social recovery for a secret: the secret is encrypted, its key is
///         split 2-of-3, and each share is sealed (ML-KEM-1024 + X25519) to a
///         guardian. A recovery request waits `delay` seconds, during which
///         the owner can veto it; then two guardians approve by re-sealing
///         their share to the request's recovery key and signing the approval
///         with their post-quantum (ML-DSA-87) key, checked on chain.
contract BackupRegistry {
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";
    uint256 public constant MAX_CARD_BYTES = 8192;
    uint256 public constant MAX_SHARE_BYTES = 16384;
    /// @notice ML-KEM-1024 public key (1,568 bytes) followed by an X25519 public key (32 bytes).
    uint256 public constant RECOVERY_KEY_BYTES = 1600;
    uint256 public constant MAX_SIGNATURE_LIFETIME = 1 hours;

    struct Backup {
        address owner;
        uint64 createdAt;
        address[3] guardians;
        bytes32[3] guardianKeyHashes;
        bytes32[3] shareHashes;
    }

    struct Request {
        bytes32 recoveryKeyHash;
        uint64 requestedAt;
        bool vetoed;
        uint8 approvals;
    }

    /// @notice Seconds between a recovery request and the first approval.
    uint256 public immutable delay;
    uint256 public backupCount;
    mapping(address => bytes32) public cardHash;
    mapping(uint256 => Backup) private _backups;
    mapping(uint256 => Request[]) private _requests;
    mapping(address => mapping(uint256 => bool)) public usedNonce;

    event CardPublished(address indexed account, bytes card);
    event BackupCreated(uint256 indexed backupId, address indexed owner, address[3] guardians, bytes[3] sealedShares);
    event RecoveryRequested(uint256 indexed backupId, uint256 indexed requestId, bytes recoveryKey);
    event Vetoed(uint256 indexed backupId, uint256 indexed requestId);
    event Approved(uint256 indexed backupId, uint256 indexed requestId, address indexed guardian, bytes resealedShare);

    error NoCard(address guardian);
    error BadGuardians();
    error BackupNotFound();
    error RequestNotFound();
    error BadRecoveryKey();
    error NotOwner();
    error NotGuardian();
    error TooEarly(uint256 opensAt);
    error IsVetoed();
    error AlreadyApproved();
    error NonceUsed();
    error Expired();
    error ExpiryTooFar();
    error ShareTooLarge();
    error CardTooLarge();
    error GuardianKeyChanged(address guardian);

    constructor(uint256 delaySeconds) {
        delay = delaySeconds;
    }

    /// @notice Publishes the caller's signed encryption card (from the key tool).
    function publishCard(bytes calldata card) external {
        if (card.length == 0 || card.length > MAX_CARD_BYTES) revert CardTooLarge();
        cardHash[msg.sender] = keccak256(card);
        emit CardPublished(msg.sender, card);
    }

    /// @notice Records a backup; pins each guardian's current post-quantum key.
    function createBackup(address[3] calldata guardians, bytes[3] calldata sealedShares)
        external
        returns (uint256 backupId)
    {
        backupId = ++backupCount;
        Backup storage b = _backups[backupId];
        b.owner = msg.sender;
        b.createdAt = uint64(block.timestamp);
        for (uint256 i = 0; i < 3; i++) {
            address g = guardians[i];
            if (g == address(0) || g == msg.sender) revert BadGuardians();
            for (uint256 j = 0; j < i; j++) {
                if (guardians[j] == g) revert BadGuardians();
            }
            if (cardHash[g] == bytes32(0)) revert NoCard(g);
            if (sealedShares[i].length == 0 || sealedShares[i].length > MAX_SHARE_BYTES) revert ShareTooLarge();
            b.guardians[i] = g;
            b.guardianKeyHashes[i] = keccak256(MlDsaCheck.currentKey(g));
            b.shareHashes[i] = keccak256(sealedShares[i]);
        }
        emit BackupCreated(backupId, msg.sender, guardians, sealedShares);
    }

    /// @notice Anyone may ask; the wait and the owner's veto protect the backup.
    function requestRecovery(uint256 backupId, bytes calldata recoveryKey) external returns (uint256 requestId) {
        _backup(backupId);
        if (recoveryKey.length != RECOVERY_KEY_BYTES) revert BadRecoveryKey();
        requestId = _requests[backupId].length;
        _requests[backupId].push(Request(keccak256(recoveryKey), uint64(block.timestamp), false, 0));
        emit RecoveryRequested(backupId, requestId, recoveryKey);
    }

    function veto(uint256 backupId, uint256 requestId) external {
        if (_backup(backupId).owner != msg.sender) revert NotOwner();
        Request storage r = _request(backupId, requestId);
        r.vetoed = true;
        emit Vetoed(backupId, requestId);
    }

    /// @notice A guardian hands their share, re-sealed to the request's
    ///         recovery key, with an ML-DSA-87 signature over the approval text.
    function approve(
        uint256 backupId,
        uint256 requestId,
        bytes calldata resealedShare,
        uint256 nonce,
        uint64 expiry,
        bytes calldata pqSignature
    ) external {
        Backup storage b = _backup(backupId);
        Request storage r = _request(backupId, requestId);
        if (r.vetoed) revert IsVetoed();
        if (block.timestamp < r.requestedAt + delay) revert TooEarly(r.requestedAt + delay);
        uint256 index = _guardianIndex(b, msg.sender);
        if (r.approvals & (1 << index) != 0) revert AlreadyApproved();
        if (block.timestamp > expiry) revert Expired();
        if (expiry > block.timestamp + MAX_SIGNATURE_LIFETIME) revert ExpiryTooFar();
        if (usedNonce[msg.sender][nonce]) revert NonceUsed();
        if (resealedShare.length == 0 || resealedShare.length > MAX_SHARE_BYTES) revert ShareTooLarge();
        if (keccak256(MlDsaCheck.currentKey(msg.sender)) != b.guardianKeyHashes[index]) {
            revert GuardianKeyChanged(msg.sender);
        }

        bytes memory text = approvalText(backupId, requestId, msg.sender, keccak256(resealedShare), nonce, expiry);
        MlDsaCheck.check(msg.sender, COSMOS_CHAIN_ID, text, pqSignature);

        usedNonce[msg.sender][nonce] = true;
        r.approvals |= uint8(1 << index);
        emit Approved(backupId, requestId, msg.sender, resealedShare);
    }

    /// @notice The exact text a guardian signs in QoreX to approve.
    function approvalText(
        uint256 backupId,
        uint256 requestId,
        address guardian,
        bytes32 resealedHash,
        uint256 nonce,
        uint64 expiry
    ) public view returns (bytes memory) {
        return ApprovalText.approve(
            ApprovalText.Approval({
                chainId: block.chainid,
                registry: address(this),
                guardian: guardian,
                backupId: backupId,
                requestId: requestId,
                recoveryKeyHash: _request(backupId, requestId).recoveryKeyHash,
                resealedHash: resealedHash,
                nonce: nonce,
                expiry: expiry
            })
        );
    }

    function getBackup(uint256 backupId) external view returns (Backup memory) {
        return _backup(backupId);
    }

    function getRequest(uint256 backupId, uint256 requestId) external view returns (Request memory) {
        return _request(backupId, requestId);
    }

    function requestCount(uint256 backupId) external view returns (uint256) {
        _backup(backupId);
        return _requests[backupId].length;
    }

    function _backup(uint256 backupId) private view returns (Backup storage b) {
        b = _backups[backupId];
        if (b.owner == address(0)) revert BackupNotFound();
    }

    function _request(uint256 backupId, uint256 requestId) private view returns (Request storage) {
        _backup(backupId);
        if (requestId >= _requests[backupId].length) revert RequestNotFound();
        return _requests[backupId][requestId];
    }

    function _guardianIndex(Backup storage b, address account) private view returns (uint256) {
        for (uint256 i = 0; i < 3; i++) {
            if (b.guardians[i] == account) return i;
        }
        revert NotGuardian();
    }
}
