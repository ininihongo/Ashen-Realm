# Preview 075: Steady Water Flow

Recent arrival directions are retained briefly for active surface-water cells. They drain through a different, physically open neighbor before reversing, even if the return tile has lower ground. If no other outlet can accept water, the old path is usable. Once the recent-direction window expires, old routes are no longer penalized. Walls, dams, tide levels, volume accounting, and flood pressure checks still apply.

Ordinary water-front processing runs in three rotating slices, up to 14 cells per slice instead of 42 at once. The wave solver still couples neighboring surfaces for coherent wave movement; urgent spillways still cascade on the action that opens them. No save reset is needed. The four quarter-size diamonds across each terrain tile are retained from Preview 074.

Test in 3D at a fork or dig a side channel from an existing pool. Water should take the viable new exit instead of immediately returning into its inlet. Close the other exit and confirm it can drain back if the old route is the only way out.
