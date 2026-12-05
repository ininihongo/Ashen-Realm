# Preview 046 · Steerable Melee

Player melee follows live facing through wind-up, contact, and follow-through,
in Classic 2D and Orthographic 3D. The host uses the latest accepted facing
at the existing midpoint hit check. Turning after contact can still turn the
animation, but never moves the completed hit or creates another. Footwork,
speed, cooldown, and NPC or projectile aim are unchanged.

Playtest: continue the same realm and equip a melee weapon. Start a swing
while looking northeast, then quickly turn southwest before contact. The
swing and any hit should be southwest, even while walking. Repeat after the
hit to confirm that only the follow-through turns. Try both views, then
repeat with a friend watching in co-op. No save migration is required.
