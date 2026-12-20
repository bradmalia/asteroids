import * as THREE from 'three';

const LEADERBOARD_API_URL = '/asteroids/api/scores';

class AudioManager {
    constructor() {
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.musicGain = this.ctx.createGain();
            this.musicGain.gain.value = 0.1;
            this.musicGain.connect(this.ctx.destination);
            this.musicOscs = [];
            this.isPlayingMusic = false;
        } catch (e) {
            console.error("AudioContext failed to initialize:", e);
            this.ctx = null;
        }
    }

    startMusic() {
        if (!this.ctx || this.isPlayingMusic) return;
        this.isPlayingMusic = true;
        
        const now = this.ctx.currentTime;
        const root = 110; // A2
        const chord = [0, 3, 7, 12]; // Minor 7th-ish
        
        chord.forEach((note, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            
            osc.type = 'triangle';
            osc.frequency.value = root * Math.pow(2, note / 12);
            
            gain.gain.value = 0.05;
            
            osc.connect(gain);
            gain.connect(this.musicGain);
            
            osc.start(now);
            this.musicOscs.push({ osc, gain });
        });

        // Simple LFO for the volume to make it "breathe"
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.value = 0.5;
        lfoGain.gain.value = 0.05;
        lfo.connect(lfoGain);
        lfoGain.connect(this.musicGain.gain);
        lfo.start();
        this.musicOscs.push({ osc: lfo, gain: lfoGain });
    }

    stopMusic() {
        if (!this.ctx) return;
        this.musicOscs.forEach(o => o.osc.stop());
        this.musicOscs = [];
        this.isPlayingMusic = false;
    }

    playShoot() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(110, this.ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.1);
    }

    playExplosion(size) {
        if (!this.ctx) return;
        const bufferSize = this.ctx.sampleRate * 0.3;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.2 * size, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        noise.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start();
    }

    playDeath() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(440, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(110, this.ctx.currentTime + 0.5);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.5);
    }
}

class Particle {
    constructor(scene, position, color, velocity) {
        const geometry = new THREE.SphereGeometry(0.1, 4, 4);
        const material = new THREE.MeshBasicMaterial({ color: color, transparent: true });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.copy(position);
        this.velocity = velocity;
        this.life = 1.0;
        this.decay = 0.02 + Math.random() * 0.02;
        this.scene = scene;
        this.scene.add(this.mesh);
    }

    update(dt) {
        this.mesh.position.add(this.velocity);
        this.life -= this.decay;
        this.mesh.material.opacity = this.life;
        this.mesh.scale.setScalar(this.life);
    }
}

class ExplosionManager {
    constructor(scene) {
        this.scene = scene;
        this.particles = [];
    }

    createExplosion(position, color, count = 20, speed = 0.1) {
        for (let i = 0; i < count; i++) {
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * speed,
                (Math.random() - 0.5) * speed,
                (Math.random() - 0.5) * speed
            );
            this.particles.push(new Particle(this.scene, position, color, velocity));
        }
    }

    createNuclearExplosion(position) {
        // 1. Huge flash
        const flashGeom = new THREE.SphereGeometry(0.1, 16, 16);
        const flashMat = new THREE.MeshBasicMaterial({ color: 0xaa00ff, transparent: true, opacity: 1 });
        const flash = new THREE.Mesh(flashGeom, flashMat);
        flash.position.copy(position);
        this.scene.add(flash);
        
        // Animate flash expansion in a separate logic or just particles
        // For simplicity and performance, we'll use a huge burst of particles
        // and a rapidly expanding sphere that fades.
        const particleCount = 200;
        const speed = 0.5;
        for (let i = 0; i < particleCount; i++) {
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * speed,
                (Math.random() - 0.5) * speed,
                (Math.random() - 0.5) * speed
            );
            this.particles.push(new Particle(this.scene, position, 0xaa00ff, velocity));
        }
        
        // Add a "mushroom cloud" effect by adding a few larger, slower particles
        for (let i = 0; i < 20; i++) {
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.1,
                Math.random() * 0.3,
                (Math.random() - 0.5) * 0.1
            );
            this.particles.push(new Particle(this.scene, position, 0xdf80ff, velocity));
        }
        
        // We can't easily animate the flash sphere without adding it to update, 
        // so we'll just rely on the massive particle burst.
        this.scene.remove(flash); 
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.update(dt);
            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                this.particles.splice(i, 1);
            }
        }
    }
}

class PowerUp {
    constructor(scene, type, position) {
        this.type = type; // 'spread', 'rear', 'ricochet', 'bomb'
        const colors = { 'spread': 0xff0000, 'rear': 0x00ff00, 'ricochet': 0x0000ff, 'bomb': 0xff00ff };
        const color = colors[type];
        const geometry = new THREE.OctahedronGeometry(1.2);
        const material = new THREE.MeshStandardMaterial({ 
            color: color, 
            emissive: color,
            emissiveIntensity: 0.5,
            metalness: 1,
            roughness: 0.3 
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.copy(position);
        this.scene = scene;
        this.scene.add(this.mesh);
        this.radius = 1.2;
        this.rotationSpeed = Math.random() * 0.02;
    }

    update(dt) {
        this.mesh.rotation.y += this.rotationSpeed;
        this.mesh.rotation.x += this.rotationSpeed;
    }
}

class InputManager {
    constructor() {
        this.keys = {};
        this.gamepadState = {
            axis0: 0,
            axis1: 0,
            button0: false,
            button1: false
        };
        this.touchState = {
            rotX: 0,
            rotY: 0,
            thrust: false,
            shoot: false
        };
        this.gpShootDebounce = false;
        this.kbShootDebounce = false;

        // Left stick axis auto-calibration: some controllers (esp. DirectInput-mode
        // pads) don't report the left stick on axes 0/1, so we detect which axes
        // actually move and map rotation/pitch to them.
        this.leftStickAxes = [0, 1];
        this.calibrated = false;
        this.motionOrder = [];

        // Edge-detected menu buttons (fire once per press)
        this.prevMenuButtons = {};
        this.menuButtonA = false;
        this.menuButtonB = false;
        this.menuDpadPress = false;

        window.addEventListener('keydown', (e) => this.keys[e.code] = true);
        window.addEventListener('keyup', (e) => this.keys[e.code] = false);
        window.addEventListener('gamepadconnected', () => {
            // Re-calibrate for the newly connected pad
            this.calibrated = false;
            this.motionOrder = [];
        });
        
        this.initTouchControls();
    }

    initTouchControls() {
        const joystick = document.getElementById('joystick-container');
        const knob = document.getElementById('joystick-knob');
        const btnThrust = document.getElementById('mb-thrust');
        const btnShoot = document.getElementById('mb-shoot');

        if (!joystick || !knob) return;

        const handleJoystick = (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = joystick.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            
            let dx = touch.clientX - centerX;
            let dy = touch.clientY - centerY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const maxDist = rect.width / 2;
            
            if (dist > maxDist) {
                dx *= maxDist / dist;
                dy *= maxDist / dist;
            }
            
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            this.touchState.rotX = dx / maxDist;
            this.touchState.rotY = dy / maxDist;
        };

        const resetJoystick = () => {
            knob.style.transform = 'translate(0, 0)';
            this.touchState.rotX = 0;
            this.touchState.rotY = 0;
        };

        joystick.addEventListener('touchstart', handleJoystick);
        joystick.addEventListener('touchmove', handleJoystick);
        joystick.addEventListener('touchend', resetJoystick);
        joystick.addEventListener('touchcancel', resetJoystick);

        if (btnThrust) {
            btnThrust.addEventListener('touchstart', (e) => { e.preventDefault(); this.touchState.thrust = true; });
            btnThrust.addEventListener('touchend', () => this.touchState.thrust = false);
            btnThrust.addEventListener('touchcancel', () => this.touchState.thrust = false);
        }
        if (btnShoot) {
            btnShoot.addEventListener('touchstart', (e) => { e.preventDefault(); this.touchState.shoot = true; });
            btnShoot.addEventListener('touchend', () => this.touchState.shoot = false);
            btnShoot.addEventListener('touchcancel', () => this.touchState.shoot = false);
        }
    }

    update() {
        const gamepads = navigator.getGamepads();
        const gp = Array.from(gamepads).find(g => g !== null);

        if (gp) {
            // Track axis movement order for left-stick calibration.
            if (!this.calibrated) {
                for (let i = 0; i < gp.axes.length; i++) {
                    const v = Math.abs(gp.axes[i] || 0);
                    if (v > 0.3 && !this.motionOrder.includes(i)) {
                        this.motionOrder.push(i);
                    }
                }
                if (this.motionOrder.length >= 2) {
                    // First two axes the player moved are the left stick (X then Y)
                    this.leftStickAxes = [this.motionOrder[0], this.motionOrder[1]];
                    this.calibrated = true;
                    console.log('Left stick calibrated to axes', this.leftStickAxes);
                }
            }
            this.gamepadState.axis0 = gp.axes[this.leftStickAxes[0]] ?? 0;
            this.gamepadState.axis1 = gp.axes[this.leftStickAxes[1]] ?? 0;
            this.gamepadState.axis2 = gp.axes[2] ?? 0;
            this.gamepadState.axis3 = gp.axes[3] ?? 0;
            this.gamepadState.button0 = gp.buttons[0]?.pressed ?? false;
            this.gamepadState.button1 = gp.buttons[1]?.pressed ?? false;

            // Edge detection for menu buttons: A (0), B (1), D-pad press
            this.menuButtonA = this.gamepadState.button0 && !this.prevMenuButtons.a;
            this.menuButtonB = this.gamepadState.button1 && !this.prevMenuButtons.b;
            this.prevMenuButtons = { a: this.gamepadState.button0, b: this.gamepadState.button1 };
            // D-pad: standard mapping puts it on buttons 12-15; some pads expose it as extra axes
            let dpadX = 0, dpadY = 0;
            if (gp.buttons[15]?.pressed) dpadX += 1;
            if (gp.buttons[14]?.pressed) dpadX -= 1;
            if (gp.buttons[13]?.pressed) dpadY += 1;
            if (gp.buttons[12]?.pressed) dpadY -= 1;
            const dpadActive = dpadX !== 0 || dpadY !== 0;
            this.menuDpadPress = dpadActive && !this.prevMenuButtons.dpad;
            this.prevMenuButtons.dpad = dpadActive;
            if (dpadX === 0 && gp.axes.length > 6) {
                const ax = gp.axes[6] ?? 0, ay = gp.axes[7] ?? 0;
                if (Math.abs(ax) > 0.5) dpadX = ax;
                if (Math.abs(ay) > 0.5) dpadY = ay;
            }
            this.gamepadState.dpadX = dpadX;
            this.gamepadState.dpadY = dpadY;
        } else {
            this.gamepadState.axis0 = 0;
            this.gamepadState.axis1 = 0;
            this.gamepadState.axis2 = 0;
            this.gamepadState.axis3 = 0;
            this.gamepadState.button0 = false;
            this.gamepadState.button1 = false;
            this.gamepadState.dpadX = 0;
            this.gamepadState.dpadY = 0;
        }
    }

    getRotationValue() {
        if (this.gamepadState.dpadX !== 0) return this.gamepadState.dpadX;
        const gpVal = Math.abs(this.gamepadState.axis0) > 0.1 ? this.gamepadState.axis0 : 0;
        const kbVal = (this.keys['ArrowRight'] || this.keys['KeyD'] ? 1 : 0) - (this.keys['ArrowLeft'] || this.keys['KeyA'] ? 1 : 0);
        const touchVal = Math.abs(this.touchState.rotX) > 0.1 ? this.touchState.rotX : 0;
        
        return gpVal !== 0 ? gpVal : (kbVal !== 0 ? kbVal : touchVal);
    }

    getPitchValue() {
        if (this.gamepadState.dpadY !== 0) return this.gamepadState.dpadY;
        const gpVal = Math.abs(this.gamepadState.axis1) > 0.1 ? this.gamepadState.axis1 : 0;
        const kbVal = (this.keys['KeyS'] ? 1 : 0) - (this.keys['KeyW'] ? 1 : 0);
        const touchVal = Math.abs(this.touchState.rotY) > 0.1 ? this.touchState.rotY : 0;
        
        return gpVal !== 0 ? gpVal : (kbVal !== 0 ? kbVal : touchVal);
    }

    getStrafingValues() {
        return {
            x: Math.abs(this.gamepadState.axis2) > 0.1 ? this.gamepadState.axis2 : 0,
            y: Math.abs(this.gamepadState.axis3) > 0.1 ? this.gamepadState.axis3 : 0
        };
    }

    isThrusting() {
        return this.keys['ArrowUp'] || this.gamepadState.button0 || this.touchState.thrust;
    }

    isShooting() {
        const kbShoot = this.keys['Space'];
        const gpShoot = this.gamepadState.button1;
        const touchShoot = this.touchState.shoot;
        
        if (gpShoot && !this.gpShootDebounce) {
            this.gpShootDebounce = true;
            return true;
        }
        if (!gpShoot) this.gpShootDebounce = false;

        if (kbShoot && !this.kbShootDebounce) {
            this.kbShootDebounce = true;
            return true;
        }
        if (!kbShoot) this.kbShootDebounce = false;

        if (touchShoot) {
            this.touchState.shoot = false; 
            return true;
        }
        
        return false;
    }
}

class Ship {
    constructor(scene) {
        this.group = new THREE.Group();
        
        const bodyGeom = new THREE.ConeGeometry(0.8, 2.5, 4);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 1, roughness: 0.3 });
        const body = new THREE.Mesh(bodyGeom, bodyMat);
        body.rotation.x = Math.PI / 2;
        this.group.add(body);

        const cockpitGeom = new THREE.SphereGeometry(0.4, 16, 16);
        const cockpitMat = new THREE.MeshStandardMaterial({ color: 0x00aaff, transparent: true, opacity: 0.7 });
        const cockpit = new THREE.Mesh(cockpitGeom, cockpitMat);
        cockpit.position.set(0, 0.4, 0.2);
        this.group.add(cockpit);

        const thrusterGeom = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16);
        this.thrusterMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
        this.thruster = new THREE.Mesh(thrusterGeom, this.thrusterMat);
        this.thruster.rotation.x = Math.PI / 2;
        this.thruster.position.set(0, 0, -1.2);
        this.group.add(this.thruster);

        this.velocity = new THREE.Vector3();
        this.scene = scene;
        this.scene.add(this.group);
        this.radius = 1.2;

        this.drones = [];
    }

    addDrone(type) {
        const colors = { 'spread': 0xff0000, 'rear': 0x00ff00, 'ricochet': 0x0000ff, 'bomb': 0xff00ff };
        const color = colors[type] || 0xaaaaaa;
        
        const droneGroup = new THREE.Group();
        
        // Orb body
        const bodyGeom = new THREE.SphereGeometry(0.6, 16, 16);
        const bodyMat = new THREE.MeshStandardMaterial({ color: color, metalness: 1, roughness: 0.3 });
        const body = new THREE.Mesh(bodyGeom, bodyMat);
        droneGroup.add(body);
        
        // Gun - made bigger
        const gunGeom = new THREE.CylinderGeometry(0.2, 0.2, 1.2, 16);
        const gunMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 1, roughness: 0.3 });
        const gun = new THREE.Mesh(gunGeom, gunMat);
        
        if (type === 'rear') {
            gun.rotation.x = -Math.PI / 2;
            gun.position.z = -0.6;
        } else {
            gun.rotation.x = Math.PI / 2;
            gun.position.z = 0.6;
        }
        droneGroup.add(gun);
        
        this.group.add(droneGroup);
        this.drones.push({ type, mesh: droneGroup });
    }

    clearDrones() {
        this.drones.forEach(d => {
            this.group.remove(d.mesh);
        });
        this.drones = [];
    }

    applyThrust(amount, dt) {
        const dir = new THREE.Vector3(0, 0, 1);
        dir.applyQuaternion(this.group.quaternion);
        this.velocity.add(dir.multiplyScalar(amount * 60 * dt));
        this.thrusterMat.color.set(0xffffff);
    }

    update(dt) {
        this.group.position.add(this.velocity);
        this.velocity.multiplyScalar(0.98); 
        this.thrusterMat.color.set(0x00ffff);

        const boundary = 30;
        if (this.group.position.x > boundary) this.group.position.x = -boundary;
        if (this.group.position.x < -boundary) this.group.position.x = boundary;
        if (this.group.position.y > boundary) this.group.position.y = -boundary;
        if (this.group.position.y < -boundary) this.group.position.y = boundary;
        // Z wrapping is handled solely by GameEngine.clampShipToView() so the
        // two wraps can't fight each other (that caused an invisible wall).
    }

    rotate(angle) {
        this.group.rotation.y += angle;
    }

    pitch(angle) {
        this.group.rotation.x += angle;
    }

    strafe(x, y, dt) {
        const sideDir = new THREE.Vector3(1, 0, 0);
        const upDir = new THREE.Vector3(0, 1, 0);
        
        sideDir.applyQuaternion(this.group.quaternion);
        upDir.applyQuaternion(this.group.quaternion);
        
        // Flip inputs to match standard gamepad behavior (Right stick)
        // Standard: X (-1 Left, 1 Right), Y (-1 Up, 1 Down)
        // Ship: Right (+X), Up (+Y)
        const strafeVel = sideDir.multiplyScalar(-x * 0.02 * 60 * dt);
        const liftVel = upDir.multiplyScalar(-y * 0.02 * 60 * dt);
        
        this.velocity.add(strafeVel).add(liftVel);
    }
}

class Asteroid {
    constructor(scene, size = 1, position = null, velocity = null) {
        this.size = size;
        const detail = 2;
        const geometry = new THREE.IcosahedronGeometry(size, detail);
        
        const positionAttribute = geometry.getAttribute('position');
        const vertex = new THREE.Vector3();
        for (let i = 0; i < positionAttribute.count; i++) {
            vertex.fromBufferAttribute(positionAttribute, i);
            const noise = 1 + (Math.random() - 0.5) * 0.4;
            vertex.multiplyScalar(noise);
            positionAttribute.setXYZ(i, vertex.x, vertex.y, vertex.z);
        }
        geometry.computeVertexNormals();

        this.material = new THREE.MeshStandardMaterial({ 
            color: 0x666666, 
            flatShading: true,
            metalness: 0.2, 
            roughness: 0.8 
        });
        
        this.mesh = new THREE.Mesh(geometry, this.material);
        if (position) {
            this.mesh.position.copy(position);
        }
        
        if (velocity) {
            this.velocity = velocity.clone();
        } else {
            this.velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.05,
                (Math.random() - 0.5) * 0.05,
                (Math.random() - 0.5) * 0.05
            );
        }
        this.rotationSpeed = new THREE.Euler(
            Math.random() * 0.02,
            Math.random() * 0.02,
            Math.random() * 0.02
        );
        
        this.scene = scene;
        this.scene.add(this.mesh);
        this.radius = size;
        this.flashTimer = 0;
    }

    update(dt) {
        this.mesh.position.add(this.velocity);
        this.mesh.rotation.x += this.rotationSpeed.x;
        this.mesh.rotation.y += this.rotationSpeed.y;
        this.mesh.rotation.z += this.rotationSpeed.z;

        if (this.flashTimer > 0) {
            this.flashTimer -= dt;
            if (this.flashTimer <= 0) this.material.color.set(0x666666);
        }

        const boundary = 30;
        if (this.mesh.position.x > boundary) this.mesh.position.x = -boundary;
        if (this.mesh.position.x < -boundary) this.mesh.position.x = boundary;
        if (this.mesh.position.y > boundary) this.mesh.position.y = -boundary;
        if (this.mesh.position.y < -boundary) this.mesh.position.y = boundary;
        if (this.mesh.position.z > boundary) this.mesh.position.z = -boundary;
        if (this.mesh.position.z < -boundary) this.mesh.position.z = boundary;
    }

    flash() {
        this.material.color.set(0xffffff);
        this.flashTimer = 0.1;
    }
}

class Bullet {
    constructor(scene, position, quaternion, color = 0xffff00, isRicochet = false, bounces = 0) {
        const geometry = new THREE.SphereGeometry(0.2, 8, 8);
        const material = new THREE.MeshBasicMaterial({ 
            color: color 
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.copy(position);
        this.mesh.quaternion.copy(quaternion);
        
        const direction = new THREE.Vector3(0, 0, 1);
        direction.applyQuaternion(quaternion);
        this.velocity = direction.multiplyScalar(0.4);
        this.life = 2.0; 
        this.isRicochet = isRicochet;
        this.bounces = bounces;
        this.ignoredAsteroids = null;
        
        this.scene = scene;
        this.scene.add(this.mesh);
        this.radius = 0.2;
    }

    update(dt) {
        this.mesh.position.add(this.velocity);
        this.life -= dt;
    }

    aimAt(target) {
        const dir = target.clone().sub(this.mesh.position).normalize();
        this.velocity.copy(dir).multiplyScalar(0.4);
        this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    }
}

class Bomb {
    constructor(scene, position, quaternion) {
        const geometry = new THREE.SphereGeometry(0.4, 16, 16);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0xff00ff, 
            metalness: 1, 
            roughness: 0.2,
            emissive: 0x330033
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.copy(position);
        this.mesh.quaternion.copy(quaternion);
        
        const direction = new THREE.Vector3(0, 0, 1);
        direction.applyQuaternion(quaternion);
        this.velocity = direction.multiplyScalar(0.2);
        this.life = 5.0; 
        this.distanceTraveled = 0;
        this.maxDistance = 30;
        this.radius = 0.4;
        this.proximityRange = 2.0;
        this.exploded = false;
        
        this.scene = scene;
        this.scene.add(this.mesh);
    }

    update(dt) {
        this.mesh.position.add(this.velocity);
        this.distanceTraveled += this.velocity.length();
        this.life -= dt;
        
        // Bombs no longer auto-explode on distance/life; 
        // they are cleaned up in cleanupBullets if life <= 0.
    }

    explode() {
        this.exploded = true;
    }
}

class GameEngine {
    constructor() {
        try {
            this.canvas = document.getElementById('game-canvas');
            this.renderer = new THREE.WebGLRenderer({ 
                canvas: this.canvas, 
                antialias: true,
                powerPreference: "high-performance"
            });
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x000000);
            this.scene.fog = new THREE.FogExp2(0x000000, 0.015);

            this.camera = new THREE.PerspectiveCamera(
                75, 
                window.innerWidth / window.innerHeight, 
                0.1, 
                1000
            );
            this.camera.position.z = 30;

            this.input = new InputManager();
            this.audio = new AudioManager();
            this.explosions = new ExplosionManager(this.scene);
            this.ship = new Ship(this.scene);
            this.asteroids = [];
            this.bullets = [];
            this.bombs = [];
            this.powerups = [];
            this.score = 0;
            this.lives = 3;
            this.currentRound = 1;
            this.asteroidSpeedMult = 1.0;
            this.gameState = 'MENU'; 
            this.menuFocusIndex = 0;
            this.isSubmittingScore = false;
            this.screenShake = 0;
            this.powerupTimer = 0;
            
            this.initLights();
            this.createStarfield();
            this.createSpaceDust();
            this.createPlanet();
            this.setupEventListeners();
            this.setupUI();
            document.getElementById('version-tag').innerText = 'v1.5.2';
            
            this.lastTime = 0;
            this.animate(0);
        } catch (e) {
            console.error("GameEngine initialization failed:", e);
            const errDiv = document.createElement('div');
            errDiv.style = "position:fixed;top:10px;left:10px;color:red;background:rgba(0,0,0,0.8);padding:10px;z-index:9999;font-family:monospace;";
            errDiv.innerText = "Critical Error: " + e.message;
            document.body.appendChild(errDiv);
        }
    }

    setupUI() {
        this.ui = {
            hud: document.getElementById('hud'),
            score: document.getElementById('score'),
            lives: document.getElementById('lives'),
            overlay: document.getElementById('overlay'),
            title: document.getElementById('title'),
            message: document.getElementById('message'),
            startBtn: document.getElementById('start-btn'),
            lbBtn: document.getElementById('leaderboard-btn'),
            lbOverlay: document.getElementById('leaderboard-overlay'),
            lbList: document.getElementById('lb-list'),
            closeLbBtn: document.getElementById('close-lb-btn'),
            hsInput: document.getElementById('high-score-input'),
            initialsInput: document.getElementById('initials-input'),
            controlsHint: document.getElementById('controls-hint')
        };

        this.ui.startBtn.addEventListener('click', () => {
            if (this.ui.hsInput.style.display === 'block') {
                this.submitHighScore();
            } else {
                this.startGame();
            }
        });
        this.ui.lbBtn.addEventListener('click', () => this.showLeaderboard());
        this.ui.closeLbBtn.addEventListener('click', () => this.hideLeaderboard());

        // Show on-screen touch controls on mobile/tablet devices
        const isTouchDevice = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
        if (isTouchDevice) {
            const mc = document.getElementById('mobile-controls');
            if (mc) mc.style.display = 'block';
        }
        
        window.addEventListener('keydown', (e) => {
            if (e.code !== 'Enter') return;
            if (this.ui.hsInput.style.display === 'block') {
                this.submitHighScore();
            } else if (this.gameState === 'MENU') {
                this.startGame();
            }
        });
    }

    // Single source of truth for the ship's depth (z) wrapping.
    // Flying past the far edge re-appears right in front of the camera;
    // flying past the camera re-appears at the far edge. No invisible walls.
    clampShipToView() {
        const p = this.ship.group.position;
        const camZ = this.camera.position.z;
        const nearWrap = camZ - 3; // stay a few units in front of the camera

        if (p.z > nearWrap) {
            p.z = -30;
        } else if (p.z < -30) {
            p.z = nearWrap;
        }
    }

    handleMenuGamepad() {
        // Map gamepad to menu navigation on MENU / GAMEOVER screens:
        // D-pad moves focus between buttons, A activates, B toggles leaderboard.
        if (this.gameState === 'PLAYING') return;

        const lbOpen = this.ui.lbOverlay.style.display !== 'none';
        const buttons = lbOpen
            ? [this.ui.closeLbBtn]
            : [this.ui.startBtn, this.ui.lbBtn];

        if (this.menuFocusIndex >= buttons.length) this.menuFocusIndex = 0;
        if (this.input.menuDpadPress) {
            this.menuFocusIndex = (this.menuFocusIndex + 1) % buttons.length;
        }
        buttons.forEach((btn, i) => btn.classList.toggle('gamepad-focus', i === this.menuFocusIndex));

        if (this.input.menuButtonA) {
            // Activate the focused button (start / submit / close leaderboard)
            buttons[this.menuFocusIndex].click();
            this.menuFocusIndex = 0;
        } else if (this.input.menuButtonB) {
            if (lbOpen) {
                this.hideLeaderboard();
            } else {
                this.showLeaderboard();
                this.menuFocusIndex = 0;
            }
        }
    }

    startGame() {
        if (this.audio.ctx && this.audio.ctx.state === 'suspended') {
            this.audio.ctx.resume();
        }
        this.audio.startMusic();

        this.gameState = 'PLAYING';
        this.score = 0;
        this.lives = 3;
        this.currentRound = 1;
        this.asteroidSpeedMult = 1.0;
        this.ui.overlay.style.display = 'none';
        this.ui.hsInput.style.display = 'none';
        this.ui.hud.style.display = 'flex';
        this.updateHUD();
        this.startRound();
        
        this.powerups.forEach(p => this.scene.remove(p.mesh));
        this.powerups = [];
        this.powerupTimer = 10;
        this.ship.clearDrones();
    }

    async submitHighScore() {
        if (this.isSubmittingScore) return;
        const initials = (this.ui.initialsInput.value || '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 3) || '???';
        const score = Math.max(0, Math.floor(this.score));

        this.isSubmittingScore = true;
        this.ui.startBtn.disabled = true;
        this.ui.startBtn.innerText = 'SAVING...';

        this.saveHighScore(initials, score);

        try {
            await fetch(LEADERBOARD_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ initials, score })
            });
        } catch (err) {
            console.warn('Global leaderboard submit failed, kept local copy:', err);
        } finally {
            this.ui.startBtn.disabled = false;
            this.isSubmittingScore = false;
            this.gameState = 'MENU';
            this.ui.hsInput.style.display = 'none';
            this.ui.title.innerText = 'MODERN ASTEROIDS';
            this.ui.message.innerText = 'Press Start or Button A on Gamepad';
            this.ui.startBtn.innerText = 'START GAME';
            if (this.ui.controlsHint) this.ui.controlsHint.style.display = '';
        }
    }

    saveHighScore(initials, score) {
        const scores = this.loadHighScores();
        scores.push({ initials: initials, score: score, date: new Date().toLocaleDateString() });
        scores.sort((a, b) => b.score - a.score);
        const topScores = scores.slice(0, 10);
        localStorage.setItem('asteroids_highscores', JSON.stringify(topScores));
    }

    loadHighScores() {
        try {
            const data = localStorage.getItem('asteroids_highscores');
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    }

    async fetchGlobalHighScores(limit = 10) {
        try {
            const res = await fetch(`${LEADERBOARD_API_URL}?limit=${encodeURIComponent(limit)}`, {
                cache: 'no-store'
            });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            const data = await res.json();
            if (!Array.isArray(data.scores)) {
                throw new Error('Malformed leaderboard response');
            }
            return { scores: data.scores, isGlobal: true };
        } catch (err) {
            console.warn('Global leaderboard fetch failed, falling back to localStorage:', err);
            return { scores: this.loadHighScores(), isGlobal: false };
        }
    }

    async showLeaderboard() {
        this.ui.lbOverlay.style.display = 'flex';
        this.ui.lbList.textContent = 'Loading global scores...';

        const { scores, isGlobal } = await this.fetchGlobalHighScores(10);
        this.ui.lbList.innerHTML = '';

        if (scores.length > 0) {
            scores.forEach((s, i) => {
                const row = document.createElement('div');
                row.className = 'lb-row';

                const left = document.createElement('span');
                left.className = 'lb-pilot';
                left.textContent = `${i + 1}. ${s.initials || '???'}`;

                const right = document.createElement('span');
                right.className = 'lb-score';
                const formattedScore = Number(s.score || 0).toLocaleString();
                right.textContent = s.date ? `${formattedScore} (${s.date})` : formattedScore;

                row.appendChild(left);
                row.appendChild(right);
                this.ui.lbList.appendChild(row);
            });
        } else {
            const empty = document.createElement('div');
            empty.textContent = 'No records yet!';
            this.ui.lbList.appendChild(empty);
        }

        if (!isGlobal) {
            const note = document.createElement('div');
            note.className = 'lb-note';
            note.textContent = 'Offline mode — showing local scores';
            this.ui.lbList.appendChild(note);
        }
    }

    hideLeaderboard() {
        this.ui.lbOverlay.style.display = 'none';
    }

    updateHUD() {
        this.ui.score.innerText = 'Score: ' + this.score;
        this.ui.lives.innerText = 'Lives: ' + this.lives;
    }

    startRound() {
        // Clear existing power-ups in space
        this.powerups.forEach(p => this.scene.remove(p.mesh));
        this.powerups = [];
        
        // Clear drones from ship
        this.ship.clearDrones();

        // +25% asteroids and +25% speed per round (was doubling — too aggressive)
        const count = Math.round(15 * Math.pow(1.25, this.currentRound - 1));
        this.spawnAsteroids(count, this.asteroidSpeedMult);
        
        // Announce round
        this.ui.message.innerText = `ROUND ${this.currentRound}`;
        this.ui.overlay.style.display = 'flex';
        this.ui.title.innerText = 'READY?';
        this.ui.startBtn.style.display = 'none';
        this.ui.lbBtn.style.display = 'none';
        if (this.ui.controlsHint) this.ui.controlsHint.style.display = 'none';
        
        setTimeout(() => {
            this.ui.overlay.style.display = 'none';
            this.ui.startBtn.style.display = 'block';
            this.ui.lbBtn.style.display = 'block';
            if (this.ui.controlsHint) this.ui.controlsHint.style.display = '';
        }, 2000);
    }

    spawnAsteroids(count, speedMult = 1.0) {
        this.asteroids.forEach(a => this.scene.remove(a.mesh));
        this.asteroids = [];
        for (let i = 0; i < count; i++) {
            const pos = new THREE.Vector3(
                THREE.MathUtils.randFloatSpread(60),
                THREE.MathUtils.randFloatSpread(60),
                THREE.MathUtils.randFloatSpread(60)
            );
            const asteroid = new Asteroid(this.scene, 1 + Math.random() * 2, pos);
            // Apply speed multiplier
            asteroid.velocity.multiplyScalar(speedMult);
            this.asteroids.push(asteroid);
        }
    }

    initLights() {
        const ambientLight = new THREE.AmbientLight(0x404040, 2);
        this.scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xffffff, 3);
        sunLight.position.set(5, 10, 5);
        this.scene.add(sunLight);

        const fillLight = new THREE.DirectionalLight(0x00aaff, 1.5);
        fillLight.position.set(-5, -10, -5);
        this.scene.add(fillLight);
    }

    // Soft circular sprite so point stars/dust render as dots, not squares
    makeDotTexture() {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 32, 32);
        return new THREE.CanvasTexture(c);
    }

    createStarfield() {
        const geometry = new THREE.BufferGeometry();
        const vertices = [];
        for (let i = 0; i < 10000; i++) {
            vertices.push(THREE.MathUtils.randFloatSpread(1000));
            vertices.push(THREE.MathUtils.randFloatSpread(1000));
            vertices.push(THREE.MathUtils.randFloatSpread(1000));
        }
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        const material = new THREE.PointsMaterial({ 
            color: 0xffffff, 
            size: 0.7, 
            sizeAttenuation: true,
            map: this.makeDotTexture(),
            transparent: true,
            depthWrite: false
        });
        this.stars = new THREE.Points(geometry, material);
        this.scene.add(this.stars);
    }

    createSpaceDust() {
        const geometry = new THREE.BufferGeometry();
        const vertices = [];
        for (let i = 0; i < 2000; i++) {
            vertices.push(THREE.MathUtils.randFloatSpread(60));
            vertices.push(THREE.MathUtils.randFloatSpread(60));
            vertices.push(THREE.MathUtils.randFloatSpread(60));
        }
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        const material = new THREE.PointsMaterial({ 
            color: 0xaaaaaa, 
            size: 0.05, 
            transparent: true, 
            opacity: 0.5,
            map: this.makeDotTexture(),
            depthWrite: false
        });
        this.dust = new THREE.Points(geometry, material);
        this.scene.add(this.dust);
    }

    createPlanet() {
        const geometry = new THREE.SphereGeometry(10, 32, 32);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x224488, 
            emissive: 0x112244,
            roughness: 0.8 
        });
        const planet = new THREE.Mesh(geometry, material);
        planet.position.set(-50, -20, -100);
        this.scene.add(planet);
        
        // Add a simple ring to the planet
        const ringGeo = new THREE.TorusGeometry(15, 0.2, 2, 64);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.5 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        planet.add(ring);
    }

    setupEventListeners() {
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    animate(time) {
        requestAnimationFrame((t) => this.animate(t));
        
        const deltaTime = (time - this.lastTime) / 1000;
        this.lastTime = time;

        this.update(deltaTime);
        this.render();
    }

    update(dt) {
        this.input.update();
        this.handleMenuGamepad();
        
        if (this.gameState === 'PLAYING') {
            this.powerupTimer -= dt;
            if (this.powerupTimer <= 0) {
                this.spawnPowerUp();
                this.powerupTimer = 15 + Math.random() * 15;
            }

            const rotVal = this.input.getRotationValue();
            if (rotVal !== 0) {
                this.ship.rotate(-rotVal * 3 * dt);
            }
            
            const pitchVal = this.input.getPitchValue();
            if (pitchVal !== 0) {
                this.ship.pitch(pitchVal * 3 * dt);
            }

            const strafeVal = this.input.getStrafingValues();
            if (strafeVal.x !== 0 || strafeVal.y !== 0) {
                this.ship.strafe(strafeVal.x, strafeVal.y, dt);
            }

            if (this.input.isThrusting()) {
                this.ship.applyThrust(0.01, dt);
            }
            if (this.input.isShooting()) {
                this.fireBullet();
                this.shakeScreen(0.1);
            }
            
            this.ship.update(dt);
            this.clampShipToView();
            this.asteroids.forEach(a => a.update(dt));
            
            if (this.asteroids.length === 0 && this.gameState === 'PLAYING') {
                this.currentRound++;
                this.asteroidSpeedMult *= 1.25;
                this.startRound();
            }

            this.bullets.forEach(b => b.update(dt));
            this.bombs.forEach(b => b.update(dt));
            this.powerups.forEach(p => p.update(dt));
            this.explosions.update(dt);
            
            this.updateDronePositions();
            this.handleCollisions();
            this.cleanupBullets();
        }
        
        this.stars.rotation.y += 0.006 * dt;
        this.stars.rotation.x += 0.003 * dt;
        
        if (this.screenShake > 0) {
            this.screenShake -= dt;
            this.camera.position.x = (Math.random() - 0.5) * this.screenShake;
            this.camera.position.y = (Math.random() - 0.5) * this.screenShake;
        } else {
            this.camera.position.x = 0;
            this.camera.position.y = 0;
        }
    }

    shakeScreen(amount) {
        this.screenShake = amount;
    }

    updateDronePositions() {
        const radius = 4.3; // Ship radius (1.2) + Gap (2.5) + Drone radius (0.6)
        const N = this.ship.drones.length;

        this.ship.drones.forEach((d, i) => {
            const phi = Math.acos(1 - 2 * (i + 0.5) / N);
            const theta = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);

            const localPos = new THREE.Vector3(
                Math.sin(phi) * Math.cos(theta),
                Math.sin(phi) * Math.sin(theta),
                Math.cos(phi)
            ).multiplyScalar(radius);

            // Since drones are children of the ship, their position is relative to the ship.
            // We set their local position to the point on the sphere.
            d.mesh.position.copy(localPos);
            
            // They should maintain the same rotation as the ship
            d.mesh.quaternion.set(0, 0, 0, 1); 
        });
    }

    fireBullet() {
        const pos = this.ship.group.position;
        const quat = this.ship.group.quaternion;
        
        // Main shot (from ship)
        this.bullets.push(new Bullet(this.scene, pos, quat, 0xffff00));
        this.audio.playShoot();

        // Drone shots
        this.ship.drones.forEach(d => {
            // Use world transforms since bullets are in the scene
            const worldPos = new THREE.Vector3();
            d.mesh.getWorldPosition(worldPos);
            
            const worldQuat = new THREE.Quaternion();
            d.mesh.getWorldQuaternion(worldQuat);

            // Calculate gun tip position in world space based on type
            let gunTipLocal = new THREE.Vector3(0, 0, 1.15);
            if (d.type === 'rear') {
                gunTipLocal.set(0, 0, -1.15);
            }
            const gunTipWorld = gunTipLocal.applyQuaternion(worldQuat).add(worldPos);
            const dQuat = worldQuat;

            if (d.type === 'spread') {
                // 10 bullets in a cone spray - Red
                const bulletCount = 10;
                const spreadAngle = 0.4; 
                for (let i = 0; i < bulletCount; i++) {
                    const phi = Math.random() * 2 * Math.PI;
                    const cosTheta = 1 - Math.random() * spreadAngle;
                    const sinTheta = Math.sqrt(1 - cosTheta * cosTheta);
                    
                    const localDir = new THREE.Vector3(
                        sinTheta * Math.cos(phi),
                        sinTheta * Math.sin(phi),
                        cosTheta
                    );
                    const worldDir = localDir.clone().applyQuaternion(dQuat);
                    const bulletQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldDir);
                    this.bullets.push(new Bullet(this.scene, gunTipWorld, bulletQuat, 0xff0000));
                }
            } else if (d.type === 'rear') {
                // Reverse shot - Green
                const rearQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)).multiply(dQuat);
                this.bullets.push(new Bullet(this.scene, gunTipWorld, rearQuat, 0x00ff00));
            } else if (d.type === 'ricochet') {
                // Ricochet shots - 4 shots spread horizontally - Blue
                const angles = [-0.3, -0.1, 0.1, 0.3];
                angles.forEach(angle => {
                    const rQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, angle, 0)).multiply(dQuat);
                    this.bullets.push(new Bullet(this.scene, gunTipWorld, rQuat, 0x0000ff, true, 0));
                });
            } else if (d.type === 'bomb') {
                // Bomb shot - Purple
                this.bombs.push(new Bomb(this.scene, gunTipWorld, dQuat));
            }
        });
    }

    cleanupBullets() {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            if (this.bullets[i].life <= 0) {
                this.scene.remove(this.bullets[i].mesh);
                this.bullets.splice(i, 1);
            }
        }
        
        for (let i = this.bombs.length - 1; i >= 0; i--) {
            if (this.bombs[i].exploded || this.bombs[i].life <= 0) {
                this.scene.remove(this.bombs[i].mesh);
                this.bombs.splice(i, 1);
            }
        }
    }

    detonateBomb(bomb) {
        const pos = bomb.mesh.position;
        this.explosions.createNuclearExplosion(pos);
        this.audio.playExplosion(4);
        this.shakeScreen(0.3);
        
        const explosionRadius = 24.0;
        for (let i = this.asteroids.length - 1; i >= 0; i--) {
            const a = this.asteroids[i];
            const dist = pos.distanceTo(a.mesh.position);
            if (dist < (explosionRadius + a.radius)) {
                this.explosions.createExplosion(a.mesh.position, 0xffff00, 10, 0.05);
                this.splitAsteroid(i);
                this.score += 100;
                this.updateHUD();
            }
        }
        this.scene.remove(bomb.mesh);
        bomb.exploded = true;
    }

    handleCollisions() {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            for (let j = this.asteroids.length - 1; j >= 0; j--) {
                const a = this.asteroids[j];
                // Ricochet bullets ignore the fragments spawned by their last
                // hit — they spawn inside the bullet and would instantly consume it.
                if (b.isRicochet && b.ignoredAsteroids && b.ignoredAsteroids.has(a)) continue;
                const dist = b.mesh.position.distanceTo(a.mesh.position);
                if (dist < (b.radius + a.radius)) {
                    this.explosions.createExplosion(b.mesh.position, 0xffff00, 10, 0.05);
                    a.flash();
                    const frags = this.splitAsteroid(j);
                    this.score += 100;
                    this.updateHUD();

                    // Ricochet: first hit destroys the bullet's target and the
                    // bullet re-aims at the nearest surviving asteroid. It hits
                    // exactly two asteroids total (original + nearest), so it is
                    // removed on its second hit.
                    if (b.isRicochet && b.bounces === 0) {
                        b.bounces = 1;
                        b.ignoredAsteroids = new Set(frags);
                        if (this.asteroids.length > 0) {
                            let nearest = null;
                            let nearestDist = Infinity;
                            for (const other of this.asteroids) {
                                if (b.ignoredAsteroids.has(other)) continue;
                                const d = b.mesh.position.distanceTo(other.mesh.position);
                                if (d < nearestDist) {
                                    nearestDist = d;
                                    nearest = other;
                                }
                            }
                            if (nearest) {
                                b.aimAt(nearest.mesh.position);
                                // Extend life so the bullet can reach its target
                                b.life = Math.max(b.life, nearestDist / 0.4 * 1.5 + 0.5);
                            }
                        }
                    } else if (b.isRicochet) {
                        // Second hit: remove the bullet for good
                        this.scene.remove(b.mesh);
                        this.bullets.splice(i, 1);
                    }
                    break;
                }
            }
        }

        for (let i = this.bombs.length - 1; i >= 0; i--) {
            const b = this.bombs[i];
            if (b.exploded) {
                this.detonateBomb(b);
                this.bombs.splice(i, 1);
                continue;
            }
            for (let j = this.asteroids.length - 1; j >= 0; j--) {
                const a = this.asteroids[j];
                const dist = b.mesh.position.distanceTo(a.mesh.position);
                if (dist < (b.radius + a.radius + b.proximityRange)) {
                    this.detonateBomb(b);
                    this.bombs.splice(i, 1);
                    break;
                }
            }
        }

        for (let i = this.powerups.length - 1; i >= 0; i--) {
            const p = this.powerups[i];
            const dist = this.ship.group.position.distanceTo(p.mesh.position);
            if (dist < (this.ship.radius + p.radius)) {
                this.ship.addDrone(p.type);
                this.explosions.createExplosion(p.mesh.position, 0x00ff00, 15, 0.1);
                this.scene.remove(p.mesh);
                this.powerups.splice(i, 1);
                this.score += 500;
                this.updateHUD();
            }
        }

        for (let a of this.asteroids) {
            const dist = this.ship.group.position.distanceTo(a.mesh.position);
            if (dist < (this.ship.radius + a.radius)) {
                this.lives--;
                this.updateHUD();
                this.shakeScreen(0.5);
                this.audio.playExplosion(2);
                this.explosions.createExplosion(this.ship.group.position, 0xff4400, 50, 0.3);
                this.ship.clearDrones();
                this.resetShip();
                if (this.lives <= 0) {
                    this.gameOver();
                }
                break;
            }
        }
    }


    resetShip() {
        this.ship.group.position.set(0, 0, 0);
        this.ship.velocity.set(0, 0, 0);
    }

    gameOver() {
        this.gameState = 'GAMEOVER';
        this.audio.playDeath();
        this.explosions.createExplosion(this.ship.group.position, 0xffaa00, 100, 0.5);
        this.ui.overlay.style.display = 'flex';
        this.ui.hud.style.display = 'none';
        this.ui.title.innerText = 'GAME OVER';
        this.ui.message.innerText = 'Final Score: ' + this.score;
        this.ui.startBtn.innerText = 'SUBMIT SCORE';
        this.ui.hsInput.style.display = 'block';
        if (this.ui.controlsHint) this.ui.controlsHint.style.display = 'none';
        this.ui.initialsInput.value = '';
        this.ui.initialsInput.focus();
    }

    spawnPowerUp() {
        const types = ['spread', 'rear', 'ricochet', 'bomb'];
        const type = types[Math.floor(Math.random() * types.length)];
        const pos = new THREE.Vector3(
            THREE.MathUtils.randFloatSpread(40),
            THREE.MathUtils.randFloatSpread(40),
            THREE.MathUtils.randFloatSpread(40)
        );
        this.powerups.push(new PowerUp(this.scene, type, pos));
    }

    splitAsteroid(index) {
        const a = this.asteroids[index];
        const pos = a.mesh.position.clone();
        const size = a.size;
        const parentVel = a.velocity.clone();
        
        this.explosions.createExplosion(pos, 0x666666, 15, 0.1);
        this.audio.playExplosion(size);
        this.scene.remove(a.mesh);
        this.asteroids.splice(index, 1);

        const fragments = [];
        if (size > 1.5 || size > 0.8) {
            const numPieces = (size > 1.5) ? 2 : 2;
            for (let i = 0; i < numPieces; i++) {
                // Pieces fly twice as fast as parent, with some random spread
                const pieceVel = parentVel.clone().multiplyScalar(1.25);
                pieceVel.add(new THREE.Vector3(
                    (Math.random() - 0.5) * 0.05,
                    (Math.random() - 0.5) * 0.05,
                    (Math.random() - 0.5) * 0.05
                ));
                const frag = this.createAsteroidAt(pos, size * 0.6, pieceVel);
                fragments.push(frag);
            }
        }
        return fragments;
    }

    createAsteroidAt(pos, size, velocity = null) {
        const asteroid = new Asteroid(this.scene, size, pos, velocity);
        this.asteroids.push(asteroid);
        return asteroid;
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }
}

new GameEngine();
