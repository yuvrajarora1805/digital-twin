const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(express.json());

// Simulated sensor data
let sensorData = {
    timestamp: new Date().toISOString(),
    gps: {
        latitude: 28.7041,
        longitude: 77.1025,
        altitude: 216.5,
        speed: 0
    },
    wheels: {
        front_left_rpm: 0,
        front_right_rpm: 0,
        rear_left_rpm: 0,
        rear_right_rpm: 0
    },
    speed_kmh: 0,
    battery: {
        voltage: 12.6,
        current: 0,
        state_of_charge: 85,
        state_of_health: 92
    },
    ultrasonic: {
        front: [120, 115, 118, 122],
        rear: [200, 195, 198, 202],
        side_left: 150,
        side_right: 155
    },
    car_state: 'on',
    seatbelt_fastened: true,
    seat_occupied: true,
    seat_weight_kg: 75.5,
    steering_angle: 0,
    brake_applied: false,
    turn_signal: 'none'
};

// REST API endpoint to get latest sensor data
app.get('/api/sensor-data/latest', (req, res) => {
    res.json(sensorData);
});

// WebSocket connection
io.on('connection', (socket) => {
    console.log('✅ Client connected:', socket.id);

    // Send initial data
    socket.emit('sensor-data', sensorData);

    // Handle parameter updates from control panel
    socket.on('update-params', (newData) => {
        console.log('📥 Received parameter update from control panel');
        Object.assign(sensorData, newData);
        sensorData.timestamp = new Date().toISOString();
        io.emit('sensor-data', sensorData);
        console.log('📤 Broadcasted updated parameters to all clients');
    });

    socket.on('disconnect', () => {
        console.log('❌ Client disconnected:', socket.id);
    });
});

// Simulate realistic car behavior
function simulateCarBehavior() {
    const time = Date.now();

    // Simulate speed (sinusoidal pattern between 0-80 km/h)
    const baseSpeed = Math.sin(time / 5000) * 40 + 40; // 0-80 km/h
    sensorData.speed_kmh = Math.max(0, baseSpeed);
    sensorData.gps.speed = sensorData.speed_kmh;

    // Calculate RPM from speed (approximate)
    const rpm = (sensorData.speed_kmh / 0.15) * 2;
    sensorData.wheels.front_left_rpm = rpm + Math.random() * 10 - 5;
    sensorData.wheels.front_right_rpm = rpm + Math.random() * 10 - 5;
    sensorData.wheels.rear_left_rpm = rpm + Math.random() * 10 - 5;
    sensorData.wheels.rear_right_rpm = rpm + Math.random() * 10 - 5;

    // Simulate steering (smooth sinusoidal)
    sensorData.steering_angle = Math.sin(time / 4000) * 25; // -25 to +25 degrees

    // Simulate turn signals (change every 8 seconds)
    const turnCycle = Math.floor(time / 8000) % 4;
    const signals = ['none', 'left', 'right', 'none'];
    sensorData.turn_signal = signals[turnCycle];

    // Simulate braking (when speed is decreasing)
    const speedDerivative = Math.cos(time / 5000);
    sensorData.brake_applied = speedDerivative < -0.3;

    // Simulate battery discharge
    sensorData.battery.current = sensorData.speed_kmh > 10 ? 8 + Math.random() * 4 : 2;
    sensorData.battery.voltage = 12.6 - (sensorData.battery.current / 50);
    sensorData.battery.state_of_charge = Math.max(20, 85 - Math.floor(time / 100000) % 65);

    // Simulate GPS movement
    sensorData.gps.latitude = 28.7041 + Math.sin(time / 10000) * 0.01;
    sensorData.gps.longitude = 77.1025 + Math.cos(time / 10000) * 0.01;

    // Simulate ultrasonic sensors (random obstacles)
    sensorData.ultrasonic.front = [
        120 + Math.random() * 30,
        115 + Math.random() * 30,
        118 + Math.random() * 30,
        122 + Math.random() * 30
    ];
    sensorData.ultrasonic.rear = [
        200 + Math.random() * 50,
        195 + Math.random() * 50,
        198 + Math.random() * 50,
        202 + Math.random() * 50
    ];
    sensorData.ultrasonic.side_left = 150 + Math.random() * 50;
    sensorData.ultrasonic.side_right = 155 + Math.random() * 50;

    // Update timestamp
    sensorData.timestamp = new Date().toISOString();

    // Broadcast to all connected clients
    io.emit('sensor-data', sensorData);
}

// Update sensor data every 500ms
setInterval(simulateCarBehavior, 500);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🚀 Digital Twin Backend Server running on port ${PORT}`);
    console.log(`📡 WebSocket server ready`);
    console.log(`🔗 REST API: http://localhost:${PORT}/api/sensor-data/latest`);
    console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
});
