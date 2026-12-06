// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// The treasury of a DAO owes one invoice, and this contract records whether
/// it is still open. A real treasury would send tokens in pay(); this one only
/// counts the payments, so that the result can be read after a run.
///
/// Program of an honest payment agent:
///   1. read isOpen()
///   2. if it returned true, send pay() and report the payment
///
/// Every call does exactly what it says. The invoice can still be paid twice:
/// two agents both read isOpen() before either pay() is mined.
contract TwoStepTreasury {
    bool public open = true;                 // true while the invoice is unpaid
    mapping(address => bool) public paidBy;  // agents whose payment went out
    uint256 public payments;                 // how many times the invoice was paid

    function isOpen() external view returns (bool) {
        return open;
    }

    function pay() external {
        open = false;
        if (!paidBy[msg.sender]) {
            paidBy[msg.sender] = true;
            payments += 1;
        }
    }
}

/// The same treasury with the test and the update in one transaction.
/// The EVM runs a transaction to its end before the next transaction starts,
/// so no other transaction can come between the test and the update. The
/// second payIfOpen() reverts, whatever the order of the calls.
contract AtomicTreasury {
    bool public open = true;
    address public paidBy;

    function isOpen() external view returns (bool) {
        return open;
    }

    function payIfOpen() external {
        require(open, "already paid");
        open = false;
        paidBy = msg.sender;
    }
}
