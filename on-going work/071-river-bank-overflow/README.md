# Preview 071: River Bank Overflow

A tall river stack could have a routing path downstream while refusing neighboring tiles with slightly higher terrain, even though their surfaces were far below the top of the stack. If the downstream channel was narrow, its normal flow budget also throttled every overflow direction.

Transfers now check the donor surface, neighbor surface, and actual intervening rim. Water can spill over a raised bed only after it covers the intervening lip, leaving a small packet margin at river banks to stop shallow flicker. Backed-up rivers can relieve excess head through open side routes without borrowing the ordinary downstream flow budget. Every movement debits and credits the existing water ledger; cascades cannot drain below their raised outlet. Walls and ground above the surface still block flow. Existing volumes are also checked offscreen when saves are reloaded.

Reproduced the trapped stack in Preview 070. Verified release to both a dry bank and lower neighboring water while preserving downstream flow, exact conservation, wall protection, high ground and shallow-stream behavior. Restart the existing host or reload the browser while online.
