// WebSocket connection
let socket = null;
let autoSync = false;
let updateCount = 0;

// Current parameter values
const params = {
    speed_kmh: 0,
    steering_angle: 0,
    brake_applied: false,
    turn_signal: 'none',
    wheels: {
        front_left_rpm: 0,
        front_right_rpm: 0,
        rear_left_rpm: 0,
        rear_right_rpm: 0
    },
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
    gps: {
        latitude: 28.7041,
        longitude: 77.1025,
        altitude: 216.5
    },
    car_state: 'on',
    seatbelt_fastened: true,
    seat_occupied: true,
    seat_weight_kg: 75.5
};

// Connect to backend
function connectWebSocket() {
    try {
        socket = io('http://localhost:3000');

        socket.on('connect', () => {
            updateConnectionStatus(true);
            console.log('✅ Connected to backend');
        });

        socket.on('disconnect', () => {
            updateConnectionStatus(false);
            console.log('❌ Disconnected from backend');
        });

        socket.on('sensor-data', (data) => {
            console.log('📡 Received data from backend:', data);
        });
    } catch (error) {
        console.error('Connection error:', error);
        updateConnectionStatus(false);
    }
}

// Update connection status
function updateConnectionStatus(connected) {
    const statusDot = document.getElementById('connectionStatus');
    const statusText = document.getElementById('statusText');

    if (connected) {
        statusDot.classList.remove('disconnected');
        statusDot.classList.add('connected');
        statusText.textContent = 'Connected';
    } else {
        statusDot.classList.remove('connected');
        statusDot.classList.add('disconnected');
        statusText.textContent = 'Disconnected';
    }
}

// Tab switching
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        const targetTab = tab.dataset.tab;

        // Update active tab
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        // Update active content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(targetTab).classList.add('active');
    });
});

// Slider value updates
function setupSlider(id, valueId, paramPath) {
    const slider = document.getElementById(id);
    const valueDisplay = document.getElementById(valueId);

    slider.addEventListener('input', (e) => {
        const value = parseFloat(e.target.value);
        valueDisplay.textContent = value;

        // Update params object
        const keys = paramPath.split('.');
        let obj = params;
        for (let i = 0; i < keys.length - 1; i++) {
            obj = obj[keys[i]];
        }
        obj[keys[keys.length - 1]] = value;

        if (autoSync) sendUpdate();
    });
}

// Setup all sliders
setupSlider('speed', 'speedValue', 'speed_kmh');
setupSlider('steering', 'steeringValue', 'steering_angle');
setupSlider('voltage', 'voltageValue', 'battery.voltage');
setupSlider('current', 'currentValue', 'battery.current');
setupSlider('soc', 'socValue', 'battery.state_of_charge');
setupSlider('soh', 'sohValue', 'battery.state_of_health');
setupSlider('seatWeight', 'seatWeightValue', 'seat_weight_kg');

// Toggle switches
function setupToggle(id, labelId, paramPath, onText = 'ON', offText = 'OFF') {
    const toggle = document.getElementById(id);
    const label = document.getElementById(labelId);

    toggle.addEventListener('change', (e) => {
        const checked = e.target.checked;
        label.textContent = checked ? onText : offText;

        // Update params
        const keys = paramPath.split('.');
        let obj = params;
        for (let i = 0; i < keys.length - 1; i++) {
            obj = obj[keys[i]];
        }
        obj[keys[keys.length - 1]] = checked;

        if (autoSync) sendUpdate();
    });
}

setupToggle('brake', 'brakeLabel', 'brake_applied');
setupToggle('seatbelt', 'seatbeltLabel', 'seatbelt_fastened');
setupToggle('seatOccupied', 'seatOccupiedLabel', 'seat_occupied', 'YES', 'NO');

// Turn signal buttons
document.querySelectorAll('[data-signal]').forEach(btn => {
    btn.addEventListener('click', () => {
        const signal = btn.dataset.signal;
        params.turn_signal = signal;

        // Update active state
        document.querySelectorAll('[data-signal]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        if (autoSync) sendUpdate();
    });
});

// Car state buttons
document.querySelectorAll('[data-state]').forEach(btn => {
    btn.addEventListener('click', () => {
        const state = btn.dataset.state;
        params.car_state = state;

        // Update active state
        document.querySelectorAll('[data-state]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        if (autoSync) sendUpdate();
    });
});

// Number inputs
function setupNumberInput(id, paramPath) {
    const input = document.getElementById(id);
    input.addEventListener('change', (e) => {
        const value = parseFloat(e.target.value);

        // Update params
        const keys = paramPath.split('.');
        let obj = params;
        for (let i = 0; i < keys.length - 1; i++) {
            obj = obj[keys[i]];
        }
        obj[keys[keys.length - 1]] = value;

        if (autoSync) sendUpdate();
    });
}

// Wheel RPM inputs
setupNumberInput('frontLeftRpm', 'wheels.front_left_rpm');
setupNumberInput('frontRightRpm', 'wheels.front_right_rpm');
setupNumberInput('rearLeftRpm', 'wheels.rear_left_rpm');
setupNumberInput('rearRightRpm', 'wheels.rear_right_rpm');

// Sensor inputs
for (let i = 1; i <= 4; i++) {
    const input = document.getElementById(`frontSensor${i}`);
    input.addEventListener('change', (e) => {
        params.ultrasonic.front[i - 1] = parseFloat(e.target.value);
        if (autoSync) sendUpdate();
    });
}

for (let i = 1; i <= 4; i++) {
    const input = document.getElementById(`rearSensor${i}`);
    input.addEventListener('change', (e) => {
        params.ultrasonic.rear[i - 1] = parseFloat(e.target.value);
        if (autoSync) sendUpdate();
    });
}

setupNumberInput('sideLeft', 'ultrasonic.side_left');
setupNumberInput('sideRight', 'ultrasonic.side_right');

// GPS inputs
setupNumberInput('latitude', 'gps.latitude');
setupNumberInput('longitude', 'gps.longitude');
setupNumberInput('altitude', 'gps.altitude');

// Preset scenarios
const presets = {
    idle: {
        speed_kmh: 0,
        steering_angle: 0,
        brake_applied: true,
        turn_signal: 'none',
        wheels: { front_left_rpm: 0, front_right_rpm: 0, rear_left_rpm: 0, rear_right_rpm: 0 }
    },
    city: {
        speed_kmh: 40,
        steering_angle: 0,
        brake_applied: false,
        turn_signal: 'none',
        wheels: { front_left_rpm: 800, front_right_rpm: 800, rear_left_rpm: 800, rear_right_rpm: 800 }
    },
    highway: {
        speed_kmh: 100,
        steering_angle: 0,
        brake_applied: false,
        turn_signal: 'none',
        wheels: { front_left_rpm: 2000, front_right_rpm: 2000, rear_left_rpm: 2000, rear_right_rpm: 2000 }
    },
    turning: {
        speed_kmh: 30,
        steering_angle: -30,
        brake_applied: false,
        turn_signal: 'left'
    },
    braking: {
        speed_kmh: 0,
        steering_angle: 0,
        brake_applied: true,
        turn_signal: 'none',
        wheels: { front_left_rpm: 0, front_right_rpm: 0, rear_left_rpm: 0, rear_right_rpm: 0 }
    },
    lowBattery: {
        battery: {
            voltage: 11.2,
            current: 2,
            state_of_charge: 15,
            state_of_health: 92
        }
    }
};

document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
        const presetName = btn.dataset.preset;
        const preset = presets[presetName];

        // Apply preset
        Object.assign(params, preset);
        updateUIFromParams();

        if (autoSync) {
            sendUpdate();
        }

        console.log(`✅ Applied preset: ${presetName}`);
    });
});

// Update UI from params
function updateUIFromParams() {
    document.getElementById('speed').value = params.speed_kmh;
    document.getElementById('speedValue').textContent = params.speed_kmh;

    document.getElementById('steering').value = params.steering_angle;
    document.getElementById('steeringValue').textContent = params.steering_angle;

    document.getElementById('brake').checked = params.brake_applied;
    document.getElementById('brakeLabel').textContent = params.brake_applied ? 'ON' : 'OFF';

    // Turn signal
    document.querySelectorAll('[data-signal]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.signal === params.turn_signal);
    });

    // Wheels
    if (params.wheels) {
        document.getElementById('frontLeftRpm').value = params.wheels.front_left_rpm;
        document.getElementById('frontRightRpm').value = params.wheels.front_right_rpm;
        document.getElementById('rearLeftRpm').value = params.wheels.rear_left_rpm;
        document.getElementById('rearRightRpm').value = params.wheels.rear_right_rpm;
    }

    // Battery
    if (params.battery) {
        document.getElementById('voltage').value = params.battery.voltage;
        document.getElementById('voltageValue').textContent = params.battery.voltage;
        document.getElementById('current').value = params.battery.current;
        document.getElementById('currentValue').textContent = params.battery.current;
        document.getElementById('soc').value = params.battery.state_of_charge;
        document.getElementById('socValue').textContent = params.battery.state_of_charge;
        document.getElementById('soh').value = params.battery.state_of_health;
        document.getElementById('sohValue').textContent = params.battery.state_of_health;
    }
}

// Send update to backend
function sendUpdate() {
    if (!socket || !socket.connected) {
        console.error('❌ Not connected to backend');
        return;
    }

    // Build sensor data object
    const sensorData = {
        timestamp: new Date().toISOString(),
        gps: {
            latitude: params.gps.latitude,
            longitude: params.gps.longitude,
            altitude: params.gps.altitude,
            speed: params.speed_kmh
        },
        wheels: params.wheels,
        speed_kmh: params.speed_kmh,
        battery: params.battery,
        ultrasonic: params.ultrasonic,
        car_state: params.car_state,
        seatbelt_fastened: params.seatbelt_fastened,
        seat_occupied: params.seat_occupied,
        seat_weight_kg: params.seat_weight_kg,
        steering_angle: params.steering_angle,
        brake_applied: params.brake_applied,
        turn_signal: params.turn_signal
    };

    // Emit to backend
    socket.emit('update-params', sensorData);

    updateCount++;
    document.getElementById('updateCount').textContent = updateCount;
    document.getElementById('lastUpdate').textContent = new Date().toLocaleTimeString();

    console.log('📤 Sent update:', sensorData);
}

// Send update button
document.getElementById('sendUpdate').addEventListener('click', sendUpdate);

// Reset all
document.getElementById('resetAll').addEventListener('click', () => {
    location.reload();
});

// Auto-sync toggle
document.getElementById('autoSync').addEventListener('click', () => {
    autoSync = !autoSync;
    const icon = document.getElementById('autoSyncIcon');
    const text = document.getElementById('autoSyncText');

    if (autoSync) {
        icon.textContent = '▶️';
        text.textContent = 'Auto-Sync ON';
    } else {
        icon.textContent = '⏸️';
        text.textContent = 'Auto-Sync OFF';
    }
});

// Initialize
connectWebSocket();

// Set initial active states
document.getElementById('signalNone').classList.add('active');
document.getElementById('stateOn').classList.add('active');
