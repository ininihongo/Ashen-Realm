# Faster multiplayer sync

The game sends pending movement and aim sooner, and checks more often for other players. On a stable connection the sender's polling interval is 64 ms when hosting on a PC and 96 ms on a cloud worker, before transport time. The host still validates movement, combat and inventory; other players' actions cannot be shown before they arrive. Client-side movement prediction and combat feedback remain active, and the remote motion buffer adapts its delay to the connection.

Interleaved player requests can now use a small update from the last snapshot the server actually sent to that particular player. Full snapshots still recover missed updates and server restarts. The update cache is bounded per server and per player. Nothing changes in the save format.

Restart the host and refresh both browsers, or use the updated Windows Portable ZIP. Compare movement, turns, attacks, and one inventory action on each screen. **Controls** shows rendering speed and last server reply time; your actual delay depends on the host, browser and network.
