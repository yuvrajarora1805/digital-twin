# Digital Twin Backend Server

Simulates realistic car sensor data for testing the digital twin frontend.

## Features

- ✅ **WebSocket Server** - Real-time data streaming
- ✅ **REST API** - HTTP endpoint for sensor data
- ✅ **Realistic Simulation**:
  - Speed variations (0-80 km/h)
  - Wheel RPM calculations
  - Steering angle changes
  - Turn signal cycling
  - Brake simulation
  - Battery discharge
  - GPS movement
  - Ultrasonic sensor readings

## Installation

```bash
cd backend
npm install
```

## Running the Server

```bash
npm start
```

Or with auto-reload:
```bash
npm run dev
```

## API Endpoints

### REST API
- **GET** `/api/sensor-data/latest` - Get latest sensor data

### WebSocket
- **Event**: `sensor-data` - Emitted every 500ms with updated sensor data

## Data Format

```json
{
  "timestamp": "2026-01-28T08:30:00.000Z",
  "gps": {
    "latitude": 28.7041,
    "longitude": 77.1025,
    "altitude": 216.5,
    "speed": 45.2
  },
  "wheels": {
    "front_left_rpm": 850,
    "front_right_rpm": 852,
    "rear_left_rpm": 848,
    "rear_right_rpm": 851
  },
  "speed_kmh": 45.2,
  "battery": {
    "voltage": 12.4,
    "current": 8.7,
    "state_of_charge": 78,
    "state_of_health": 92
  },
  "ultrasonic": {
    "front": [120, 115, 118, 122],
    "rear": [200, 195, 198, 202],
    "side_left": 150,
    "side_right": 155
  },
  "car_state": "on",
  "seatbelt_fastened": true,
  "seat_occupied": true,
  "seat_weight_kg": 75.5,
  "steering_angle": -15,
  "brake_applied": false,
  "turn_signal": "left"
}
```

## Simulation Behavior

- **Speed**: Sinusoidal pattern (0-80 km/h) over 10 seconds
- **Steering**: Smooth turns (-25° to +25°) over 8 seconds
- **Turn Signals**: Cycles through none → left → right → none every 8 seconds
- **Braking**: Activates when speed is decreasing
- **Battery**: Gradual discharge based on speed
- **GPS**: Circular movement pattern
- **Sensors**: Random obstacle detection

## Testing

Test WebSocket connection:
```javascript
const socket = io('http://localhost:3000');
socket.on('sensor-data', (data) => {
  console.log('Received:', data);
});
```

Test REST API:
```bash
curl http://localhost:3000/api/sensor-data/latest
```
