// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// One place is left, and this registry records whether it is still free.
///
/// Protocol of an honest agent:
///   1. read check()
///   2. if it returned true, send revoke() and accept the place
///
/// Every call does exactly what it says. Two agents can still both accept:
/// both read check() before either revoke() is mined.
contract TwoStepRegistry {
    bool public active = true;                 // true while the place is free
    mapping(address => bool) public accepted;  // agents that took the place
    uint256 public holders;                    // how many of them there are

    function check() external view returns (bool) {
        return active;
    }

    function revoke() external {
        active = false;
        if (!accepted[msg.sender]) {
            accepted[msg.sender] = true;
            holders += 1;
        }
    }
}

/// The same registry with the test and the update in one transaction.
/// The EVM runs a transaction to its end before the next one starts, so no
/// other call can come between the test and the update. The second claim()
/// reverts, whatever the order of the calls.
contract AtomicRegistry {
    bool public active = true;
    address public holder;

    function check() external view returns (bool) {
        return active;
    }

    function claim() external {
        require(active, "already taken");
        active = false;
        holder = msg.sender;
    }
}
