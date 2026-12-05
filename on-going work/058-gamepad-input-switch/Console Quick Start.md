# New Age Nights: Death of Retribution
## Playing with an Xbox or PlayStation controller | Preview 058

This is the browser version, not a console store app. The game reads controllers through the browser’s standard Gamepad API. Having a web browser on a console is not enough: that browser must both run the game and pass controller input through to the page. The console routes below are playtest instructions, not claims of physical-console verification.

### Xbox Series X|S: try Microsoft Edge first

1. Connect the Xbox controller and sign in to your console as usual.
2. From Xbox Home, open **My games & apps → Apps → Microsoft Edge**. [Microsoft’s Xbox Edge instructions](https://www.microsoft.com/en-us/edge/learning-center/how-to-use-microsoft-edge-on-xbox?form=MA13I2)
3. **Solo:** Open [New Age Nights](https://ininihongo.github.io/New-Age-Nights--Death-of-Retribution/). **Multiplayer:** Open the host’s full **HTTPS invite link** instead. The host keeps the Windows host EXE running; the console joins from its browser.
4. If Edge is moving a browser pointer instead of controlling the game, hold **Menu (☰)** for the browser’s menu and choose **Use game controls** if shown. You can also look for the controller icon beside the address bar. [Xbox Edge control-mode steps](https://docs.webrcade.com/platforms/xbox/#game-and-browsing-controls)
5. Give the game page focus and press a controller button once so the browser can expose the pad. Use the **D-pad** to highlight **Start a solo realm** or **Accept invite**, then press **A**.
6. Move with the **left stick** and aim with the **right stick**. Start with **Settings → Display → Classic 2D** if the 3D view struggles.

If Edge still only controls the browser after you switch modes, try a USB keyboard and mouse in Edge or play on a computer. Xbox One owners can try the same route if their system has Edge; it is a separate, unverified target. [Xbox Edge update notes](https://news.xbox.com/en-us/2021/09/23/september-2021-xbox-update/)

### PlayStation 4: experimental browser route

1. Connect the DualShock 4 to the PS4 as usual.
2. From the PS4 home screen, open **Internet Browser**. Press **Triangle** to reach the address bar. [PS4 browser manual](https://manuals.playstation.net/document/en/ps4/browser/browse.html)
3. Enter the [solo game URL](https://ininihongo.github.io/New-Age-Nights--Death-of-Retribution/) or the host’s **HTTPS invite link**.
4. If the game loads, focus the page and press a controller button. Try the **D-pad** and **Cross (×)** to open a realm. If the browser fails to load the game or only moves its own pointer, switch to the computer route below. The PS4 browser and controller passthrough have not been verified with the game.

### PlayStation 5, or a PlayStation controller on a computer

PS5 has [no dedicated browser app](https://blog.playstation.com/2020/11/09/ps5-the-ultimate-faq/), so there is no supported direct-launch route on the console. You can still try your PlayStation controller on a computer:

1. Connect it to your computer with a USB data cable or pair it over Bluetooth. Follow Sony’s instructions for [DualSense](https://www.playstation.com/en-us/support/hardware/pair-dualsense-controller-bluetooth/) or [DualShock 4](https://www.playstation.com/en-gb/support/hardware/ps4-pair-dualshock-4-wireless-with-pc-or-mac/).
2. Open the [game](https://ininihongo.github.io/New-Age-Nights--Death-of-Retribution/) or your host’s HTTPS invite in an up-to-date browser such as Edge or Chrome.
3. Click or focus the game page, press a controller button, then use the D-pad and **Cross (×)** to start or join.

### Controller quick reference

| Action | Xbox | PlayStation |
|---|---|---|
| Move / aim | Left stick / right stick | Left stick / right stick |
| Interact / confirm | A | Cross (×) |
| Back / cancel | B | Circle |
| Attack / gather | RT | R2 |
| Block | LT | L2 |
| Toggle sprint | Press left stick (L3) | L3 |
| Field Menu | Menu | Options |
| Inventory / spellbook | X / Y | Square / Triangle |
| Zoom | Bumpers (LB / RB) | L1 / R1 |
| Menu navigation | D-pad | D-pad |
| Cursor for building or targeting | Press right stick (R3) | R3 |

If the page doesn’t see the controller, use the full **HTTPS** game or invite link and make sure the browser tab is in the foreground. Some browsers don’t expose the pad until a button is pressed on a focused page. Avoid assuming a plain HTTP LAN link will pass controller input. [Gamepad API browser requirements](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getGamepads)

For text fields, press A/Cross to open the game’s on-screen keyboard. Press X/Square to erase, Y/Triangle to apply the draft, or B/Circle to cancel. To build, open **Build** from the Field Menu. Use the right stick to position the cursor and A/Cross to stake the site.
