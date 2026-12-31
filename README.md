# Train-Network_2D

## G0084 — Train Network

Open `G0084/index.html` directly in a modern browser. The main menu appears first; choose **Start**, **Select level**, or **Settings**. Both levels can be selected directly, and no build step or external runtime dependencies are required.

### Controls

- Click a junction to cycle its route.
- Use Left/Right to select a junction and Space to cycle it.
- Start dispatch from the button; Pause or `P` freezes the trains and timer. Resume from the button or `P`.
- `R` or Retry resets the current level.
- Mute toggles the original Web Audio feedback.
- Use **Show route tip** below the map for a level-specific hint.
- Settings in the main menu control sound effects and nonessential glow effects.

### Winning routes

- **Level 1:** Click junction A once to send amber north. Click junction B once to send teal west. Start dispatch and let both trains arrive.
- **Level 2:** Keep junction A on its east route and crossing on its east route. Click junction B once to send teal west. Start dispatch; amber waits safely when the crossing is closed, then continues. Reach both stations before the 30-second limit.
- Next level appears after the Level 1 clear. Play Again returns to the tutorial.

### Verification

Verified locally in the browser at desktop and mobile sizes: main-menu launch, both level-specific hints, both level wins and transitions, pointer and keyboard routing, collision failure, Pause/Resume with a frozen clock, Retry/Play Again, mute/unmute, and responsive layout. No browser console errors were observed. The routes above are the intended winning sequence. No separate automated test suite is configured.

AI assistance: Copilot SDK in VS Code assisted with implementation and verification. Team changes: none.
