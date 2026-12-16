import * as THREE from 'three';

class GameEngine {
    constructor() {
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

        this.camera = new THREE.PerspectiveCamera(
            75, 
            window.innerWidth / window.innerHeight, 
            0.1, 
            1000
        );
        this.camera.position.z = 30;

        this.initLights();
        this.createStarfield();
        this.setupEventListeners();
        
        this.lastTime = 0;
        this.animate(0);
    }

    initLights() {
        const ambientLight = new THREE.AmbientLight(0x404040, 2);
        this.scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xffffff, 3);
        sunLight.position.set(5, 10, 5);
        this.scene.add(sunLight);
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
            sizeAttenuation: true 
        });
        this.stars = new THREE.Points(geometry, material);
        this.scene.add(this.stars);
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
        // Rotate starfield slowly for depth
        this.stars.rotation.y += 0.0001;
        this.stars.rotation.x += 0.00005;
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }
}

new GameEngine();
