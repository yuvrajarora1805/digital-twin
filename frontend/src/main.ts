import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { io, Socket } from 'socket.io-client';

// ============================================================================
// CONFIGURATION
// ============================================================================
const API_URL = 'http://localhost:3000'; // Change this to your self-hosted API URL
const SOCKET_URL = 'http://localhost:3000';

// ============================================================================
// TYPES
// ============================================================================
interface SensorData {
  timestamp: string;
  gps: {
    latitude: number;
    longitude: number;
    altitude: number;
    speed: number;
  };
  wheels: {
    front_left_rpm: number;
    front_right_rpm: number;
    rear_left_rpm: number;
    rear_right_rpm: number;
  };
  speed_kmh: number;
  battery: {
    voltage: number;
    current: number;
    state_of_charge: number;
    state_of_health: number;
  };
  ultrasonic: {
    front: number[];
    rear: number[];
    side_left: number;
    side_right: number;
  };
  car_state: 'on' | 'off';
  seatbelt_fastened: boolean;
  seat_occupied: boolean;
  seat_weight_kg: number;
  steering_angle: number; // -45 to 45 degrees (left/right)
  brake_applied: boolean;
  turn_signal: 'none' | 'left' | 'right'; // Turn indicator state
}

// ============================================================================
// 3D SCENE SETUP
// ============================================================================
class CarViewer3D {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private carGroup: THREE.Group;
  private wheels: THREE.Mesh[] = [];
  private sensorMarkers: THREE.Mesh[] = [];
  private autoRotate: boolean = true;
  private steeringWheel: THREE.Mesh | null = null;
  private road: THREE.Mesh | null = null;
  private roadOffset: number = 0;
  private brakeLights: THREE.Mesh[] = [];
  private turnIndicators: { left: THREE.Mesh[], right: THREE.Mesh[] } = { left: [], right: [] };
  private hood: THREE.Mesh | null = null;
  private hoodOpen: boolean = false;
  private motorGroup: THREE.Group | null = null;
  private motorShaft: THREE.Mesh | null = null;
  private motorGearbox: THREE.Mesh | null = null;
  private motorRotating: boolean = false;
  private raycaster: THREE.Raycaster = new THREE.Raycaster();
  private mouse: THREE.Vector2 = new THREE.Vector2();
  private boot: THREE.Mesh | null = null;
  private bootOpen: boolean = false;
  private batteryGroup: THREE.Group | null = null;
  private bodyMaterial: THREE.MeshStandardMaterial | null = null;

  constructor(container: HTMLElement) {
    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x13131f);
    this.scene.fog = new THREE.Fog(0x13131f, 10, 50);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.set(8, 4, 8);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = 1.0;

    // Lights
    this.setupLights();

    // Car
    this.carGroup = new THREE.Group();
    this.createBeetleCar();
    this.scene.add(this.carGroup);

    // Road
    this.createRoad();

    // Ground
    this.createGround();

    // Click handler for hood
    this.setupClickHandler(container);

    // Handle resize
    window.addEventListener('resize', () => this.onWindowResize(container));

    // Start animation
    this.animate();
  }

  private setupLights(): void {
    // Ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambientLight);

    // Main directional light
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 5);
    mainLight.castShadow = true;
    mainLight.shadow.camera.left = -10;
    mainLight.shadow.camera.right = 10;
    mainLight.shadow.camera.top = 10;
    mainLight.shadow.camera.bottom = -10;
    mainLight.shadow.mapSize.width = 2048;
    mainLight.shadow.mapSize.height = 2048;
    this.scene.add(mainLight);

    // Fill lights
    const fillLight1 = new THREE.DirectionalLight(0x00f5ff, 0.3);
    fillLight1.position.set(-5, 3, -5);
    this.scene.add(fillLight1);

    const fillLight2 = new THREE.DirectionalLight(0xff00ff, 0.3);
    fillLight2.position.set(5, 3, -5);
    this.scene.add(fillLight2);

    // Rim light
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.5);
    rimLight.position.set(0, 5, -10);
    this.scene.add(rimLight);
  }

  private createBeetleCar(): void {
    // Car body (simplified Beetle shape)
    const bodyGeometry = new THREE.SphereGeometry(1.5, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x5de6d9,
      metalness: 0.7,
      roughness: 0.3,
      envMapIntensity: 1,
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.8;
    body.castShadow = true;
    body.receiveShadow = true;
    this.carGroup.add(body);

    // Hood (front) - clickable
    const hoodGeometry = new THREE.SphereGeometry(0.8, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.hood = new THREE.Mesh(hoodGeometry, bodyMaterial);
    this.hood.position.set(0, 0.5, 1.8);
    this.hood.rotation.x = Math.PI * 0.1;
    this.hood.castShadow = true;
    this.hood.userData = { clickable: true, type: 'hood' };
    this.carGroup.add(this.hood);

    // Store bodyMaterial for boot
    this.bodyMaterial = bodyMaterial;

    // Note: Rear/boot is created later in createBoot() method
    // This allows it to be clickable and open to reveal battery

    // Windows
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x222244,
      metalness: 0.9,
      roughness: 0.1,
      transparent: true,
      opacity: 0.6,
    });

    const windowGeometry = new THREE.SphereGeometry(1.3, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.4);
    const windows = new THREE.Mesh(windowGeometry, windowMaterial);
    windows.position.y = 1.3;
    this.carGroup.add(windows);

    // Steering wheel
    this.createSteeringWheel();

    // Wheels
    this.createWheels();

    // Headlights
    this.createHeadlights();

    // Brake lights
    this.createBrakeLights();

    // Turn indicators
    this.createTurnIndicators();

    // Sensor markers (disabled - removed blue dots)
    // this.createSensorMarkers();

    // Chrome bumpers
    this.createBumpers();

    // EV Motor (hidden initially)
    this.createEVMotor();

    // Boot with battery (rear trunk)
    this.createBoot();
    this.createBattery();
  }

  private createWheels(): void {
    const wheelGeometry = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 32);
    const tireMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1a1a,
      roughness: 0.9,
    });

    const rimGeometry = new THREE.CylinderGeometry(0.25, 0.25, 0.32, 32);
    const rimMaterial = new THREE.MeshStandardMaterial({
      color: 0xcccccc,
      metalness: 0.9,
      roughness: 0.1,
    });

    const wheelPositions = [
      { x: -1.2, z: 1.2 },  // Front left
      { x: 1.2, z: 1.2 },   // Front right
      { x: -1.2, z: -1.2 }, // Rear left
      { x: 1.2, z: -1.2 },  // Rear right
    ];

    wheelPositions.forEach((pos) => {
      const wheelGroup = new THREE.Group();

      const tire = new THREE.Mesh(wheelGeometry, tireMaterial);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);

      const rim = new THREE.Mesh(rimGeometry, rimMaterial);
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);

      wheelGroup.position.set(pos.x, 0.4, pos.z);
      this.carGroup.add(wheelGroup);
      this.wheels.push(tire);
    });
  }

  private createHeadlights(): void {
    // Round beetle-style headlights
    const lightGeometry = new THREE.SphereGeometry(0.18, 32, 32);
    const lightMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffee,
      emissive: 0xffffdd,
      emissiveIntensity: 0.8,
      metalness: 0.9,
      roughness: 0.1,
    });

    const leftLight = new THREE.Mesh(lightGeometry, lightMaterial);
    leftLight.position.set(-0.6, 0.6, 2.3);
    this.carGroup.add(leftLight);

    const rightLight = new THREE.Mesh(lightGeometry, lightMaterial);
    rightLight.position.set(0.6, 0.6, 2.3);
    this.carGroup.add(rightLight);
  }

  private createBumpers(): void {
    const bumperGeometry = new THREE.BoxGeometry(2.5, 0.1, 0.2);
    const bumperMaterial = new THREE.MeshStandardMaterial({
      color: 0xcccccc,
      metalness: 0.9,
      roughness: 0.1,
    });

    const frontBumper = new THREE.Mesh(bumperGeometry, bumperMaterial);
    frontBumper.position.set(0, 0.3, 2.4);
    this.carGroup.add(frontBumper);

    const rearBumper = new THREE.Mesh(bumperGeometry, bumperMaterial);
    rearBumper.position.set(0, 0.3, -2.4);
    this.carGroup.add(rearBumper);
  }

  private createSensorMarkers(): void {
    const markerGeometry = new THREE.SphereGeometry(0.08, 16, 16);
    const markerMaterial = new THREE.MeshStandardMaterial({
      color: 0x00f5ff,
      emissive: 0x00f5ff,
      emissiveIntensity: 0.8,
    });

    // Front sensors (4)
    for (let i = 0; i < 4; i++) {
      const marker = new THREE.Mesh(markerGeometry, markerMaterial);
      marker.position.set(-1.2 + i * 0.8, 0.5, 2.2);
      this.carGroup.add(marker);
      this.sensorMarkers.push(marker);
    }

    // Rear sensors (4)
    for (let i = 0; i < 4; i++) {
      const marker = new THREE.Mesh(markerGeometry, markerMaterial);
      marker.position.set(-1.2 + i * 0.8, 0.5, -2.2);
      this.carGroup.add(marker);
      this.sensorMarkers.push(marker);
    }

    // Side sensors (2)
    const leftMarker = new THREE.Mesh(markerGeometry, markerMaterial);
    leftMarker.position.set(-1.6, 0.8, 0);
    this.carGroup.add(leftMarker);
    this.sensorMarkers.push(leftMarker);

    const rightMarker = new THREE.Mesh(markerGeometry, markerMaterial);
    rightMarker.position.set(1.6, 0.8, 0);
    this.carGroup.add(rightMarker);
    this.sensorMarkers.push(rightMarker);
  }

  private createGround(): void {
    const groundGeometry = new THREE.CircleGeometry(20, 64);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1a2e,
      roughness: 0.8,
      metalness: 0.2,
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Grid
    const gridHelper = new THREE.GridHelper(20, 20, 0x00f5ff, 0x2a2a3e);
    gridHelper.material.opacity = 0.2;
    gridHelper.material.transparent = true;
    this.scene.add(gridHelper);
  }

  private createSteeringWheel(): void {
    const wheelGroup = new THREE.Group();

    // Steering wheel rim
    const rimGeometry = new THREE.TorusGeometry(0.25, 0.03, 16, 32);
    const rimMaterial = new THREE.MeshStandardMaterial({
      color: 0x222222,
      metalness: 0.3,
      roughness: 0.7,
    });
    const rim = new THREE.Mesh(rimGeometry, rimMaterial);
    wheelGroup.add(rim);

    // Steering wheel spokes
    const spokeGeometry = new THREE.BoxGeometry(0.4, 0.02, 0.02);
    const spoke1 = new THREE.Mesh(spokeGeometry, rimMaterial);
    const spoke2 = new THREE.Mesh(spokeGeometry, rimMaterial);
    spoke2.rotation.z = Math.PI / 2;
    wheelGroup.add(spoke1, spoke2);

    wheelGroup.position.set(0.5, 0.9, 1.2);
    wheelGroup.rotation.y = Math.PI / 2;
    wheelGroup.rotation.x = -Math.PI / 6;

    this.steeringWheel = rim;
    this.carGroup.add(wheelGroup);
  }

  private createRoad(): void {
    // Road surface with texture
    const roadGeometry = new THREE.PlaneGeometry(10, 100);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    // Road background
    ctx.fillStyle = '#2a2a3e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Lane markings
    ctx.strokeStyle = '#ffff00';
    ctx.lineWidth = 8;
    ctx.setLineDash([40, 40]);

    // Center line
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.stroke();

    // Side lines
    ctx.setLineDash([]);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(50, 0);
    ctx.lineTo(50, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(canvas.width - 50, 0);
    ctx.lineTo(canvas.width - 50, canvas.height);
    ctx.stroke();

    const roadTexture = new THREE.CanvasTexture(canvas);
    roadTexture.wrapS = THREE.RepeatWrapping;
    roadTexture.wrapT = THREE.RepeatWrapping;
    roadTexture.repeat.set(1, 4);

    const roadMaterial = new THREE.MeshStandardMaterial({
      map: roadTexture,
      roughness: 0.9,
    });

    this.road = new THREE.Mesh(roadGeometry, roadMaterial);
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.y = 0.01;
    this.scene.add(this.road);
  }

  private createBrakeLights(): void {
    // Round beetle-style brake lights
    const lightGeometry = new THREE.SphereGeometry(0.12, 32, 32);
    const lightMaterial = new THREE.MeshStandardMaterial({
      color: 0xff0000,
      emissive: 0xff0000,
      emissiveIntensity: 0,
      metalness: 0.8,
      roughness: 0.2,
    });

    const leftBrake = new THREE.Mesh(lightGeometry, lightMaterial.clone());
    leftBrake.position.set(-0.6, 0.7, -2.3);
    this.carGroup.add(leftBrake);
    this.brakeLights.push(leftBrake);

    const rightBrake = new THREE.Mesh(lightGeometry, lightMaterial.clone());
    rightBrake.position.set(0.6, 0.7, -2.3);
    this.carGroup.add(rightBrake);
    this.brakeLights.push(rightBrake);
  }

  private createTurnIndicators(): void {
    // Round beetle-style turn indicators (orange)
    const indicatorGeometry = new THREE.SphereGeometry(0.1, 32, 32);
    const indicatorMaterial = new THREE.MeshStandardMaterial({
      color: 0xff8800,
      emissive: 0xff8800,
      emissiveIntensity: 0,
      metalness: 0.8,
      roughness: 0.2,
    });

    // Front left
    const frontLeft = new THREE.Mesh(indicatorGeometry, indicatorMaterial.clone());
    frontLeft.position.set(-0.9, 0.6, 2.2);
    this.carGroup.add(frontLeft);
    this.turnIndicators.left.push(frontLeft);

    // Front right
    const frontRight = new THREE.Mesh(indicatorGeometry, indicatorMaterial.clone());
    frontRight.position.set(0.9, 0.6, 2.2);
    this.carGroup.add(frontRight);
    this.turnIndicators.right.push(frontRight);

    // Rear left
    const rearLeft = new THREE.Mesh(indicatorGeometry, indicatorMaterial.clone());
    rearLeft.position.set(-0.9, 0.7, -2.2);
    this.carGroup.add(rearLeft);
    this.turnIndicators.left.push(rearLeft);

    // Rear right
    const rearRight = new THREE.Mesh(indicatorGeometry, indicatorMaterial.clone());
    rearRight.position.set(0.9, 0.7, -2.2);
    this.carGroup.add(rearRight);
    this.turnIndicators.right.push(rearRight);
  }

  private createEVMotor(): void {
    this.motorGroup = new THREE.Group();
    this.motorGroup.visible = false;
    this.motorGroup.position.set(0, 0.5, 1.8);

    // Electric motor body (clickable)
    const motorGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.6, 32);
    const motorMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a90e2,
      metalness: 0.8,
      roughness: 0.2,
    });
    const motor = new THREE.Mesh(motorGeometry, motorMaterial);
    motor.rotation.z = Math.PI / 2;
    motor.userData = { clickable: true, type: 'motor' };
    this.motorGroup.add(motor);

    // Motor shaft (will rotate)
    const shaftGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.8, 16);
    const shaftMaterial = new THREE.MeshStandardMaterial({
      color: 0xcccccc,
      metalness: 0.9,
      roughness: 0.1,
    });
    this.motorShaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
    this.motorShaft.rotation.z = Math.PI / 2;
    this.motorShaft.position.x = 0.5;
    this.motorShaft.userData = { clickable: true, type: 'motor' };
    this.motorGroup.add(this.motorShaft);

    // Transmission/gearbox (will rotate)
    const gearboxGeometry = new THREE.BoxGeometry(0.4, 0.3, 0.3);
    const gearboxMaterial = new THREE.MeshStandardMaterial({
      color: 0x666666,
      metalness: 0.7,
      roughness: 0.3,
    });
    this.motorGearbox = new THREE.Mesh(gearboxGeometry, gearboxMaterial);
    this.motorGearbox.position.x = 0.8;
    this.motorGearbox.userData = { clickable: true, type: 'motor' };
    this.motorGroup.add(this.motorGearbox);

    // Cooling fins
    for (let i = 0; i < 8; i++) {
      const finGeometry = new THREE.BoxGeometry(0.02, 0.5, 0.4);
      const fin = new THREE.Mesh(finGeometry, motorMaterial);
      fin.position.x = -0.25 + i * 0.07;
      this.motorGroup.add(fin);
    }

    // Power cables
    const cableGeometry = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8);
    const cableMaterial = new THREE.MeshStandardMaterial({
      color: 0xff6600,
      roughness: 0.8,
    });
    const cable1 = new THREE.Mesh(cableGeometry, cableMaterial);
    cable1.position.set(-0.3, 0.3, 0.1);
    cable1.rotation.z = Math.PI / 4;
    this.motorGroup.add(cable1);

    const cable2 = new THREE.Mesh(cableGeometry, cableMaterial.clone());
    cable2.position.set(-0.3, 0.3, -0.1);
    cable2.rotation.z = Math.PI / 4;
    this.motorGroup.add(cable2);

    this.carGroup.add(this.motorGroup);
  }

  private setupClickHandler(container: HTMLElement): void {
    container.addEventListener('click', (event) => {
      const rect = container.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.camera);
      const intersects = this.raycaster.intersectObjects(this.carGroup.children, true);

      if (intersects.length > 0) {
        const object = intersects[0].object;
        console.log('🖱️ Clicked object:', object.userData);
        if (object.userData.clickable) {
          if (object.userData.type === 'hood') {
            this.toggleHood();
          } else if (object.userData.type === 'motor') {
            this.toggleMotorRotation();
          } else if (object.userData.type === 'boot') {
            this.toggleBoot();
          }
        }
      }
    });
  }

  private toggleHood(): void {
    this.hoodOpen = !this.hoodOpen;

    if (this.hood && this.motorGroup) {
      if (this.hoodOpen) {
        // Open hood animation
        this.hood.rotation.x = -Math.PI / 4;
        this.hood.position.y = 0.8;
        this.motorGroup.visible = true;
        console.log('🔧 Hood opened - EV motor visible');
      } else {
        // Close hood animation
        this.hood.rotation.x = 0;
        this.hood.position.y = 0.6;
        this.motorGroup.visible = false;
        console.log('🔧 Hood closed');
      }
    }
  }

  private toggleMotorRotation(): void {
    this.motorRotating = !this.motorRotating;

    if (this.motorRotating) {
      console.log('⚡ Motor started - Shaft and transmission rotating');
    } else {
      console.log('⚡ Motor stopped');
    }
  }

  public updateSteering(angle: number): void {
    if (this.steeringWheel) {
      // Rotate steering wheel based on angle (-45 to 45 degrees)
      const rotation = (angle * Math.PI) / 180;
      this.steeringWheel.rotation.z = rotation;
    }

    // Also rotate front wheels slightly
    if (this.wheels.length >= 2) {
      const wheelAngle = (angle * Math.PI) / 360; // Less rotation for wheels
      this.wheels[0].rotation.y = wheelAngle; // Front left
      this.wheels[1].rotation.y = wheelAngle; // Front right
    }
  }

  public updateRoadMovement(speed: number, direction: 'straight' | 'left' | 'right'): void {
    if (!this.road) return;

    // Move road texture based on speed
    const roadSpeed = speed / 100;
    this.roadOffset += roadSpeed * 0.01;

    if (this.road.material instanceof THREE.MeshStandardMaterial && this.road.material.map) {
      this.road.material.map.offset.y = this.roadOffset;
    }

    // Shift road position based on turn direction
    let targetX = 0;
    if (direction === 'left') {
      targetX = 1.5;
    } else if (direction === 'right') {
      targetX = -1.5;
    }

    // Smooth transition
    this.road.position.x += (targetX - this.road.position.x) * 0.05;
  }

  public updateBrakeLights(braking: boolean): void {
    this.brakeLights.forEach(light => {
      const material = light.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = braking ? 1.0 : 0.0;
    });
  }

  public updateTurnSignals(signal: 'none' | 'left' | 'right'): void {
    // Blinking effect
    const blinkState = Math.floor(Date.now() / 500) % 2 === 0;
    const intensity = blinkState ? 1.0 : 0.0;

    this.turnIndicators.left.forEach(light => {
      const material = light.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = signal === 'left' ? intensity : 0.0;
    });

    this.turnIndicators.right.forEach(light => {
      const material = light.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = signal === 'right' ? intensity : 0.0;
    });
  }

  public updateWheelRotation(rpm: number[]): void {
    this.wheels.forEach((wheel, index) => {
      if (rpm[index]) {
        // Slowed down rotation: 0.02 instead of 0.1 for smoother animation
        wheel.rotation.x += (rpm[index] / 60) * 0.02;
      }
    });
  }

  public updateSensorGlow(distances: number[]): void {
    this.sensorMarkers.forEach((marker, index) => {
      if (distances[index] !== undefined) {
        const intensity = Math.max(0, 1 - distances[index] / 300);
        (marker.material as THREE.MeshStandardMaterial).emissiveIntensity = intensity * 2;
      }
    });
  }

  public toggleAutoRotate(): void {
    this.autoRotate = !this.autoRotate;
    this.controls.autoRotate = this.autoRotate;
  }

  public resetView(): void {
    this.camera.position.set(8, 4, 8);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  private onWindowResize(container: HTMLElement): void {
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    this.controls.update();
    // Animate motor rotation
    if (this.motorRotating && this.motorShaft && this.motorGearbox) {
      this.motorShaft.rotation.x += 0.1; // Fast rotation
      this.motorGearbox.rotation.x += 0.05; // Slower gearbox rotation
    }

    this.renderer.render(this.scene, this.camera);
  };

  private createBoot(): void {
    // Boot/trunk lid - same size as hood for balanced proportions
    const bootGeometry = new THREE.SphereGeometry(0.8, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.5);

    // Use the same material as car body for consistent look
    if (!this.bodyMaterial) {
      this.bodyMaterial = new THREE.MeshStandardMaterial({
        color: 0x5de6d9,
        metalness: 0.7,
        roughness: 0.3,
      });
    }

    this.boot = new THREE.Mesh(bootGeometry, this.bodyMaterial);
    this.boot.position.set(0, 0.6, -1.8); // Rear of car
    this.boot.rotation.x = -Math.PI * 0.1; // Slight downward angle when closed
    this.boot.castShadow = true;
    this.boot.userData = { clickable: true, type: 'boot' };
    this.carGroup.add(this.boot);
    console.log('✅ Boot created with userData:', this.boot.userData);
  }

  private createBattery(): void {
    this.batteryGroup = new THREE.Group();
    this.batteryGroup.visible = false;
    this.batteryGroup.position.set(0, 0.3, -1.8); // Match boot position

    // Battery pack
    const batteryGeometry = new THREE.BoxGeometry(1.2, 0.4, 0.6);
    const batteryMaterial = new THREE.MeshStandardMaterial({
      color: 0x2ecc71,
      metalness: 0.7,
      roughness: 0.3,
    });
    const battery = new THREE.Mesh(batteryGeometry, batteryMaterial);
    this.batteryGroup.add(battery);

    // Battery terminals
    const terminalGeometry = new THREE.CylinderGeometry(0.05, 0.05, 0.1, 16);
    const posTerminal = new THREE.Mesh(terminalGeometry, new THREE.MeshStandardMaterial({ color: 0xff0000 }));
    posTerminal.position.set(0.3, 0.25, 0);
    this.batteryGroup.add(posTerminal);

    const negTerminal = new THREE.Mesh(terminalGeometry, new THREE.MeshStandardMaterial({ color: 0x000000 }));
    negTerminal.position.set(-0.3, 0.25, 0);
    this.batteryGroup.add(negTerminal);

    this.carGroup.add(this.batteryGroup);
  }

  private toggleBoot(): void {
    this.bootOpen = !this.bootOpen;

    if (this.boot && this.batteryGroup) {
      if (this.bootOpen) {
        // Open boot animation - rotate upward
        this.boot.rotation.x = Math.PI / 3; // Rotate UP 60 degrees (positive)
        this.boot.position.y = 1.0; // Lift up
        this.batteryGroup.visible = true;
        console.log('🔋 Boot opened - Battery visible');
      } else {
        // Close boot animation
        this.boot.rotation.x = -Math.PI * 0.1; // Back to slight downward angle
        this.boot.position.y = 0.6; // Back down
        this.batteryGroup.visible = false;
        console.log('🔋 Boot closed');
      }
    }
  }
}

// ============================================================================
// UI CONTROLLER
// ============================================================================
class DashboardUI {
  private elements: { [key: string]: HTMLElement } = {};

  constructor() {
    this.cacheElements();
  }

  private cacheElements(): void {
    const ids = [
      'connectionStatus', 'connectionText',
      'gpsLat', 'gpsLon', 'gpsAlt',
      'speedValue', 'speedGauge',
      'batteryVoltage', 'batteryCurrent', 'batterySoC', 'batterySoH', 'batteryLevel',
      'rpmFL', 'rpmFR', 'rpmRL', 'rpmRR',
      'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR',
      'carState', 'carStateIcon', 'seatbelt', 'seatbeltIcon',
      'seatOccupancy', 'seatIcon', 'seatWeight',
      'alertsList', 'ultrasonicFL', 'ultrasonicFR'
    ];

    ids.forEach(id => {
      const element = document.getElementById(id);
      if (element) this.elements[id] = element;
    });

    // Cache sensor bars
    for (let i = 0; i < 4; i++) {
      const front = document.getElementById(`frontSensor${i}`);
      const rear = document.getElementById(`rearSensor${i}`);
      if (front) this.elements[`frontSensor${i}`] = front;
      if (rear) this.elements[`rearSensor${i}`] = rear;
    }

    const sideL = document.getElementById('sideSensorL');
    const sideR = document.getElementById('sideSensorR');
    if (sideL) this.elements['sideSensorL'] = sideL;
    if (sideR) this.elements['sideSensorR'] = sideR;
  }

  public updateConnectionStatus(connected: boolean): void {
    const status = this.elements['connectionStatus'];
    const text = this.elements['connectionText'];

    if (status && text) {
      if (connected) {
        status.classList.add('connected');
        status.classList.remove('disconnected');
        text.textContent = 'Connected';
      } else {
        status.classList.remove('connected');
        status.classList.add('disconnected');
        text.textContent = 'Disconnected';
      }
    }
  }

  public updateSensorData(data: SensorData): void {
    // GPS
    this.setText('gpsLat', data.gps.latitude.toFixed(6));
    this.setText('gpsLon', data.gps.longitude.toFixed(6));
    this.setText('gpsAlt', `${data.gps.altitude.toFixed(1)} m`);

    // Speed
    this.setText('speedValue', Math.round(data.speed_kmh).toString());
    this.updateSpeedGauge(data.speed_kmh);

    // Battery
    this.setText('batteryVoltage', `${data.battery.voltage.toFixed(1)} V`);
    this.setText('batteryCurrent', `${data.battery.current.toFixed(1)} A`);
    this.setText('batterySoC', `${data.battery.state_of_charge}%`);
    this.setText('batterySoH', `${data.battery.state_of_health}%`);
    this.updateBatteryLevel(data.battery.state_of_charge);

    // Wheels
    this.setText('rpmFL', `${data.wheels.front_left_rpm} RPM`);
    this.setText('rpmFR', `${data.wheels.front_right_rpm} RPM`);
    this.setText('rpmRL', `${data.wheels.rear_left_rpm} RPM`);
    this.setText('rpmRR', `${data.wheels.rear_right_rpm} RPM`);
    this.updateWheelAnimations(data.wheels);

    // Ultrasonic sensors
    this.updateProximitySensors(data.ultrasonic);

    // Car status
    this.updateCarStatus(data);
  }

  private setText(id: string, text: string): void {
    if (this.elements[id]) {
      this.elements[id].textContent = text;
    }
  }

  private updateSpeedGauge(speed: number): void {
    const gauge = this.elements['speedGauge'];
    if (gauge) {
      const maxSpeed = 200;
      const percentage = Math.min(speed / maxSpeed, 1);
      const dashOffset = 251.2 * (1 - percentage);
      gauge.style.strokeDashoffset = dashOffset.toString();
    }
  }

  private updateBatteryLevel(soc: number): void {
    const battery = this.elements['batteryLevel'];
    if (battery) {
      battery.style.width = `${soc}%`;
    }
  }

  private updateWheelAnimations(wheels: SensorData['wheels']): void {
    const wheelElements = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'];
    const rpms = [
      wheels.front_left_rpm,
      wheels.front_right_rpm,
      wheels.rear_left_rpm,
      wheels.rear_right_rpm
    ];

    wheelElements.forEach((id, index) => {
      const element = this.elements[id];
      if (element && rpms[index] > 0) {
        const duration = 60 / rpms[index];
        element.style.animationDuration = `${duration}s`;
      }
    });
  }

  private updateProximitySensors(ultrasonic: SensorData['ultrasonic']): void {
    // Front sensors
    ultrasonic.front.forEach((distance, index) => {
      const element = this.elements[`frontSensor${index}`];
      if (element) {
        this.updateSensorBar(element, distance);
      }
    });

    // Rear sensors
    ultrasonic.rear.forEach((distance, index) => {
      const element = this.elements[`rearSensor${index}`];
      if (element) {
        this.updateSensorBar(element, distance);
      }
    });

    // Side sensors
    this.updateSensorBar(this.elements['sideSensorL'], ultrasonic.side_left);
    this.updateSensorBar(this.elements['sideSensorR'], ultrasonic.side_right);

    // Update overlay badges
    if (ultrasonic.front[0] !== undefined) {
      const flBadge = this.elements['ultrasonicFL'];
      if (flBadge) {
        const valueSpan = flBadge.querySelector('.badge-value');
        if (valueSpan) valueSpan.textContent = `${ultrasonic.front[0]}cm`;
      }
    }

    if (ultrasonic.front[3] !== undefined) {
      const frBadge = this.elements['ultrasonicFR'];
      if (frBadge) {
        const valueSpan = frBadge.querySelector('.badge-value');
        if (valueSpan) valueSpan.textContent = `${ultrasonic.front[3]}cm`;
      }
    }
  }

  private updateSensorBar(element: HTMLElement, distance: number): void {
    if (!element) return;

    const maxDistance = 300;
    const percentage = Math.max(0, Math.min(100, (1 - distance / maxDistance) * 100));

    if (percentage > 50) {
      element.classList.add('active');
    } else {
      element.classList.remove('active');
    }
  }

  private updateCarStatus(data: SensorData): void {
    // Car state
    const isOn = data.car_state === 'on';
    this.setText('carState', isOn ? 'ON' : 'OFF');
    if (this.elements['carStateIcon']) {
      this.elements['carStateIcon'].textContent = isOn ? '🟢' : '🔴';
    }

    // Seatbelt
    this.setText('seatbelt', data.seatbelt_fastened ? 'Fastened' : 'Not Fastened');
    if (this.elements['seatbeltIcon']) {
      this.elements['seatbeltIcon'].textContent = data.seatbelt_fastened ? '✅' : '⚠️';
    }

    // Seat occupancy
    this.setText('seatOccupancy', data.seat_occupied ? 'Occupied' : 'Empty');
    if (this.elements['seatIcon']) {
      this.elements['seatIcon'].textContent = data.seat_occupied ? '👤' : '⭕';
    }

    this.setText('seatWeight', `${data.seat_weight_kg.toFixed(1)} kg`);
  }

  public addAlert(message: string, type: 'info' | 'warning' | 'danger' = 'info'): void {
    const alertsList = this.elements['alertsList'];
    if (!alertsList) return;

    const icons = { info: 'ℹ️', warning: '⚠️', danger: '🚨' };

    const alert = document.createElement('div');
    alert.className = `alert-item ${type}`;
    alert.innerHTML = `
      <span class="alert-icon">${icons[type]}</span>
      <span>${message}</span>
    `;

    alertsList.insertBefore(alert, alertsList.firstChild);

    // Keep only last 5 alerts
    while (alertsList.children.length > 5) {
      alertsList.removeChild(alertsList.lastChild!);
    }
  }
}

// ============================================================================
// WEBSOCKET CONNECTION
// ============================================================================
class WebSocketService {
  private socket: Socket | null = null;
  private onDataCallback: ((data: SensorData) => void) | null = null;
  private onStatusCallback: ((connected: boolean) => void) | null = null;

  public connect(): void {
    this.socket = io(SOCKET_URL, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 10
    });

    this.socket.on('connect', () => {
      console.log('✅ Connected to server');
      if (this.onStatusCallback) this.onStatusCallback(true);
    });

    this.socket.on('disconnect', () => {
      console.log('❌ Disconnected from server');
      if (this.onStatusCallback) this.onStatusCallback(false);
    });

    this.socket.on('sensor-data', (data: SensorData) => {
      if (this.onDataCallback) this.onDataCallback(data);
    });

    this.socket.on('connect_error', (error) => {
      console.error('Connection error:', error);
    });
  }

  public onData(callback: (data: SensorData) => void): void {
    this.onDataCallback = callback;
  }

  public onStatus(callback: (connected: boolean) => void): void {
    this.onStatusCallback = callback;
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
    }
  }
}

// ============================================================================
// APPLICATION INITIALIZATION
// ============================================================================
class App {
  private viewer: CarViewer3D;
  private ui: DashboardUI;
  private ws: WebSocketService;

  constructor() {
    // Initialize 3D viewer
    const container = document.getElementById('canvas-container');
    if (!container) throw new Error('Canvas container not found');
    this.viewer = new CarViewer3D(container);

    // Initialize UI
    this.ui = new DashboardUI();

    // Initialize WebSocket
    this.ws = new WebSocketService();
    this.setupWebSocket();

    // Setup controls
    this.setupControls();

    // Start demo mode
    this.startDemoMode();
  }

  private setupWebSocket(): void {
    this.ws.onStatus((connected) => {
      this.ui.updateConnectionStatus(connected);
      if (connected) {
        this.ui.addAlert('Connected to vehicle', 'info');
      } else {
        this.ui.addAlert('Connection lost', 'warning');
      }
    });

    this.ws.onData((data) => {
      this.handleSensorData(data);
    });

    // Try to connect
    this.ws.connect();
  }

  private handleSensorData(data: SensorData): void {
    // Update UI
    this.ui.updateSensorData(data);

    // Update 3D model
    const wheelRPMs = [
      data.wheels.front_left_rpm,
      data.wheels.front_right_rpm,
      data.wheels.rear_left_rpm,
      data.wheels.rear_right_rpm
    ];
    this.viewer.updateWheelRotation(wheelRPMs);

    // Update sensor glow
    const allDistances = [
      ...data.ultrasonic.front,
      ...data.ultrasonic.rear,
      data.ultrasonic.side_left,
      data.ultrasonic.side_right
    ];
    this.viewer.updateSensorGlow(allDistances);

    // Update steering
    this.viewer.updateSteering(data.steering_angle);

    // Update road movement
    let direction: 'straight' | 'left' | 'right' = 'straight';
    if (data.steering_angle < -10) direction = 'left';
    else if (data.steering_angle > 10) direction = 'right';
    this.viewer.updateRoadMovement(data.speed_kmh, direction);

    // Update brake lights
    this.viewer.updateBrakeLights(data.brake_applied);

    // Update turn signals
    this.viewer.updateTurnSignals(data.turn_signal);

    // Check for alerts
    this.checkAlerts(data);
  }

  private checkAlerts(data: SensorData): void {
    // Theft detection
    if (data.car_state === 'on' && !data.seat_occupied) {
      this.ui.addAlert('⚠️ THEFT ALERT: Car is ON but no driver detected!', 'danger');
    }

    // Proximity warnings
    const minFront = Math.min(...data.ultrasonic.front);
    const minRear = Math.min(...data.ultrasonic.rear);

    if (minFront < 30) {
      this.ui.addAlert('Front obstacle detected!', 'warning');
    }
    if (minRear < 30) {
      this.ui.addAlert('Rear obstacle detected!', 'warning');
    }

    // Battery warnings
    if (data.battery.state_of_charge < 20) {
      this.ui.addAlert('Low battery warning', 'warning');
    }

    // Seatbelt warning
    if (data.car_state === 'on' && data.seat_occupied && !data.seatbelt_fastened) {
      this.ui.addAlert('Seatbelt not fastened!', 'warning');
    }
  }

  private setupControls(): void {
    const resetBtn = document.getElementById('resetView');
    const rotateBtn = document.getElementById('toggleRotation');

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this.viewer.resetView();
      });
    }

    if (rotateBtn) {
      rotateBtn.addEventListener('click', () => {
        this.viewer.toggleAutoRotate();
        rotateBtn.textContent = rotateBtn.textContent === 'Auto Rotate'
          ? 'Stop Rotation'
          : 'Auto Rotate';
      });
    }
  }

  private startDemoMode(): void {
    // Generate demo data for testing
    let demoSpeed = 0;
    let demoRPM = 0;
    let steeringAngle = 0;
    let turnSignal: 'none' | 'left' | 'right' = 'none';
    let lastTurnChange = Date.now();

    setInterval(() => {
      demoSpeed = Math.sin(Date.now() / 2000) * 50 + 50;
      demoRPM = (demoSpeed / 0.15) * 2; // Approximate RPM from speed

      // Simulate steering (sinusoidal pattern)
      steeringAngle = Math.sin(Date.now() / 3000) * 30; // -30 to +30 degrees

      // Simulate turn signals (change every 5 seconds)
      if (Date.now() - lastTurnChange > 5000) {
        const signals: ('none' | 'left' | 'right')[] = ['none', 'left', 'right', 'none'];
        turnSignal = signals[Math.floor(Math.random() * signals.length)];
        lastTurnChange = Date.now();
      }

      // Simulate braking (when speed is decreasing)
      const braking = Math.cos(Date.now() / 2000) < -0.5;

      const demoData: SensorData = {
        timestamp: new Date().toISOString(),
        gps: {
          latitude: 28.7041 + Math.random() * 0.001,
          longitude: 77.1025 + Math.random() * 0.001,
          altitude: 216.5,
          speed: demoSpeed
        },
        wheels: {
          front_left_rpm: demoRPM + Math.random() * 5,
          front_right_rpm: demoRPM + Math.random() * 5,
          rear_left_rpm: demoRPM + Math.random() * 5,
          rear_right_rpm: demoRPM + Math.random() * 5
        },
        speed_kmh: demoSpeed,
        battery: {
          voltage: 12.6 - Math.random() * 0.2,
          current: 8.5 + Math.random() * 2,
          state_of_charge: 85 - Math.floor(Date.now() / 10000) % 20,
          state_of_health: 92
        },
        ultrasonic: {
          front: [120, 115, 118, 122].map(v => v + Math.random() * 20),
          rear: [200, 195, 198, 202].map(v => v + Math.random() * 20),
          side_left: 150 + Math.random() * 30,
          side_right: 155 + Math.random() * 30
        },
        car_state: 'on',
        seatbelt_fastened: true,
        seat_occupied: true,
        seat_weight_kg: 75.5,
        steering_angle: steeringAngle,
        brake_applied: braking,
        turn_signal: turnSignal
      };

      this.handleSensorData(demoData);
    }, 500); // Update every 500ms (0.5 seconds) - ready for API data fetching
  }
}

// Start the application
new App();
