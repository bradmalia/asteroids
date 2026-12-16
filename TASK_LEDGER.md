# Task Ledger - Modern Asteroids 3D

### T1: Project Setup & Boilerplate
- [ ] AC-1: Initialize Three.js scene, camera, and renderer.
- [ ] AC-2: Implement the core game loop and resize handler.
- [ ] AC-3: Create a basic starfield background.

### T2: Input System
- [ ] AC-1: Implement Keyboard listeners (WASD/Arrows, Space).
- [ ] AC-2: Implement Gamepad API polling (Left Stick, Button A, Button B).
- [ ] AC-3: Create a unified input state object for the GameEngine.

### T3: Ship Implementation
- [ ] AC-1: Create 3D ship model with cockpit and thruster.
- [ ] AC-2: Implement "floaty" movement (acceleration, friction, rotation).
- [ ] AC-3: Implement 3D screen wrapping for the ship.

### T4: Asteroid Generation
- [ ] AC-1: Implement procedural 3D asteroid generation (randomized vertices).
- [ ] AC-2: Implement asteroid spawning logic and wrapping.
- [ ] AC-3: Implement asteroid rotation and movement.

### T5: Combat Logic
- [ ] AC-1: Implement bullet firing mechanism and lifetime.
- [ ] AC-2: Implement Sphere-to-Sphere collision detection.
- [ ] AC-3: Implement Asteroid splitting logic (Large -> Medium -> Small).
- [ ] AC-4: Implement ship-asteroid collision and life reduction.

### T6: UI & HUD Implementation
- [ ] AC-1: Create HUD for Score and Lives.
- [ ] AC-2: Implement Main Menu and Game Over screens.
- [ ] AC-3: Implement the transition flow (Menu -> Game -> Over).

### T7: Persistence & High Scores
- [ ] AC-1: Implement local JSON save/load for high scores.
- [ ] AC-2: Create the Leaderboard UI screen.
- [ ] AC-3: Integrate score saving upon Game Over.

### T8: Polish & Audio
- [ ] AC-1: Integrate high-fidelity sound effects (Shoot, Explode, Hit).
- [ ] AC-2: Implement background space music loop.
- [ ] AC-3: Add visual polish (Thruster glow, Asteroid hit flash, Screen shake).
