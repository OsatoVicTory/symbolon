# AI usage

Symbolon has no AI inside the product: every rule is plain code, encryption runs in the page, and every signature check runs in the contract.

AI coding assistants helped build it:

- drafting the contracts, the tests and the web app from a written specification;
- reading the QoreChain kits' published packages and documentation to find the exact message types, endpoints and precompile interfaces;
- writing the test doubles and the break checks (each security check was removed in turn to confirm a test fails without it).

Every fact the code relies on was checked by running it (tests, testnet transactions, REST calls) or by reading the pinned package or document. The testnet deployment and the full recovery run in the README come from real runs.
