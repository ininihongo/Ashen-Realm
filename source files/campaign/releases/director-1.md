# Director 1 release record

This is the public engineering and story-design history, not an export from anyone's private save.

- Remove the external movement role: Daedalus is an NPC with a home range and supply duties. DM requests may read local observations and write constrained story records without joining or ticking the realm.
- Generate named settlements with real building footprints, indoor services, residents and new workshops. Render through enterable doorways, not painted settlement icons.
- Preserve campaign continuity: store who assembled, what was taken, where they walked, what happened and whether they returned or stayed. Flight, failure, and occupation are real outcomes rather than a fixed narration.
- Keep public GitHub content separate from private saves. Automatically check the public hook catalog separately from gameplay, validate it and cache the last known good catalog. Keep player messages and save events out of the public repository by default.
- Make the first terrain pass finite and deterministic: tides, limited springs, rainfall and runoff at active cells, chunk excavation in 0.1-height increments, plate-boundary height changes, damage and regional surges. This is not a physically continuous global fluid or continent-translation model yet.

Validation: model and Worker checks cover physical entry, dialogue, local-only NPC radio, ordered event travel and outcomes, finite water, dirt conservation, non-player DM access, and GitHub hook schema and cache. Real browser preview checked cloud startup, outgoing radio, a generated eight-resident village, and indoor market entry.
