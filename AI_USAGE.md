# AI usage

Symbolon has no AI inside the product: every rule is plain code, encryption runs in the page, and every signature check runs in the contract.

AI coding assistants helped build it:

- drafting the contracts, the tests and the web app from a written specification;
- reading the QoreChain kits' published packages and documentation to find the exact message types, endpoints and precompile interfaces;
- writing the test doubles and the break checks (each security check was removed in turn to confirm a test fails without it).

Every fact the code relies on was checked by running it (tests, testnet transactions, REST calls) or by reading the pinned package or document. The testnet deployment and the full recovery run in the README come from real runs.

## How the interface was made

The owner chose a reference design (found on Mobbin, One Page Love or Dribbble) as a mood board for the look. An AI coding session then built the interface from the project's own UI research, in that style: it wrote the landing page, the guardian ring, recovery timeline and "what a thief sees" visuals, and every screen, checked colour contrast with a script, and screenshotted each page at desktop and phone size. It changed the interface layer only: the contracts, the sealing and signing code, and the plain-English refusal messages were left as they were, and their tests still pass.
